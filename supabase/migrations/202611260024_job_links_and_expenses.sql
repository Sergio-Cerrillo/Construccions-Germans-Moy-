begin;

alter table public.jobs add column lead_id uuid references public.leads(id);

update public.jobs j set lead_id = coalesce(
  (select q.lead_id from public.quotes q where q.id = j.quote_id),
  (select l.id from public.leads l where l.contact_id = j.contact_id order by l.received_at desc, l.id limit 1)
);

create table public.job_quote_links (
  quote_id uuid primary key references public.quotes(id),
  job_id uuid not null references public.jobs(id) on delete cascade
);
create index job_quote_links_job_idx on public.job_quote_links(job_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs(id),
  title text not null check (length(btrim(title)) between 1 and 200),
  summary text not null default '' check (length(summary) <= 5000),
  net_amount numeric(14,2) check (net_amount >= 0),
  gross_amount numeric(14,2) check (gross_amount >= net_amount),
  document_path text unique,
  document_name text,
  document_type text check (document_type in ('application/pdf','image/jpeg','image/png','image/webp')),
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  check ((net_amount is null) = (gross_amount is null)),
  check ((document_path is null) = (document_name is null) and (document_path is null) = (document_type is null)),
  check (document_path is null or split_part(document_path,'/',1) = id::text)
);
create index expenses_job_idx on public.expenses(job_id);

alter table public.job_quote_links enable row level security;
alter table public.expenses enable row level security;
grant select on public.job_quote_links to authenticated;
grant select,insert,update on public.expenses to authenticated;
create policy job_quotes_admin on public.job_quote_links for select to authenticated using (private.is_admin());
create policy expenses_read on public.expenses for select to authenticated using (private.is_admin());
create policy expenses_insert on public.expenses for insert to authenticated with check (private.is_admin());
create policy expenses_update on public.expenses for update to authenticated using (private.is_admin()) with check (private.is_admin());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('expense-documents','expense-documents',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create policy expense_file_read on storage.objects for select to authenticated using (bucket_id = 'expense-documents' and private.is_admin());
create policy expense_file_insert on storage.objects for insert to authenticated with check (bucket_id = 'expense-documents' and private.is_admin());
create policy expense_file_delete on storage.objects for delete to authenticated using (bucket_id = 'expense-documents' and private.is_admin());

create table public.expense_file_cleanup (
  object_path text primary key,
  created_at timestamptz not null default now()
);
alter table public.expense_file_cleanup enable row level security;
grant select, delete on public.expense_file_cleanup to authenticated;
create policy expense_cleanup_admin on public.expense_file_cleanup for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create function private.queue_expense_file_cleanup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.document_path is not null and old.document_path is distinct from new.document_path then
    insert into public.expense_file_cleanup(object_path) values(old.document_path) on conflict do nothing;
  end if;
  return new;
end
$$;
create trigger expense_file_cleanup after update of document_path on public.expenses
for each row execute function private.queue_expense_file_cleanup();

create function private.set_converted_job_client()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.quote_id is not null then
    perform 1 from public.job_quote_links where quote_id = new.quote_id;
    if found then raise exception 'El presupuesto ya está vinculado a otra obra.'; end if;
    select q.lead_id into new.lead_id from public.quotes q where q.id = new.quote_id;
  end if;
  return new;
end
$$;
create trigger converted_job_client before insert on public.jobs
for each row execute function private.set_converted_job_client();

create function public.workspace_job_link(p_job uuid, p_kind text, p_record uuid, p_link boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Sin permiso para gestionar obras.'; end if;
  perform 1 from public.jobs where id = p_job and archived_at is null for update;
  if not found then raise exception 'La obra ya no está disponible.'; end if;

  if p_kind = 'client' then
    update public.jobs set lead_id = p_record,
      contact_id = (select contact_id from public.leads where id = p_record)
    where id = p_job;
  elsif p_kind = 'quote' then
    if p_link then
      perform 1 from public.quotes where id = p_record for update;
      if not found then raise exception 'El presupuesto ya no existe.'; end if;
      if exists (select 1 from public.jobs where quote_id = p_record) then
        raise exception 'Ese presupuesto ya es el presupuesto de origen de una obra.';
      end if;
      insert into public.job_quote_links(quote_id,job_id) values(p_record,p_job)
      on conflict (quote_id) do nothing;
      if not exists (select 1 from public.job_quote_links where quote_id = p_record and job_id = p_job) then
        raise exception 'El presupuesto ya está vinculado a otra obra.';
      end if;
    else
      delete from public.job_quote_links where quote_id = p_record and job_id = p_job;
    end if;
  elsif p_kind = 'expense' then
    update public.expenses set job_id = case when p_link then p_job end
    where id = p_record and (job_id = p_job or (p_link and job_id is null));
    if not found then raise exception 'El gasto ya no está disponible para esta obra.'; end if;
  elsif p_kind = 'legacy-expense' then
    update public.invoices set job_id = case when p_link then p_job end
    where id = p_record and kind = 'incoming' and status <> 'void'
      and (job_id = p_job or (p_link and job_id is null));
    if not found then raise exception 'El gasto ya no está disponible para esta obra.'; end if;
  else
    raise exception 'Tipo de vínculo no válido.';
  end if;
end
$$;
revoke all on function public.workspace_job_link(uuid,text,uuid,boolean) from public, anon;
grant execute on function public.workspace_job_link(uuid,text,uuid,boolean) to authenticated;

create or replace function public.delete_quote(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare q public.quotes%rowtype;
begin
 if private.is_admin() is distinct from true then raise exception 'No tienes permiso para eliminar presupuestos.'; end if;
 select * into q from public.quotes where id = p_id for update;
 if not found then raise exception 'El presupuesto ya no existe. Recarga la página.'; end if;
 if exists(select 1 from public.jobs where quote_id = q.id or (q.engagement_id is not null and engagement_id = q.engagement_id))
    or exists(select 1 from public.job_quote_links where quote_id = q.id) then
  raise exception 'No se puede eliminar un presupuesto vinculado a una obra.';
 end if;
 if exists(select 1 from public.quotes where previous_version_id = q.id) then
  raise exception 'Este presupuesto tiene versiones posteriores. Elimina primero esas versiones.';
 end if;
 delete from public.quote_lines where quote_id = q.id;
 delete from public.quotes where id = q.id;
end; $$;

create or replace function public.delete_client(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.leads%rowtype;
begin
 if private.is_admin() is distinct from true then raise exception 'No tienes permiso para eliminar clientes.'; end if;
 select * into c from public.leads where id = p_id for update;
 if not found then raise exception 'El cliente ya no existe. Recarga la página.'; end if;
 perform 1 from public.engagements where lead_id = c.id for update;
 if exists(select 1 from public.quotes where lead_id = c.id or engagement_id in (select id from public.engagements where lead_id = c.id)) then
  raise exception 'El cliente tiene presupuestos. Elimínalos antes de eliminar su ficha.';
 end if;
 if exists(select 1 from public.jobs where lead_id = c.id or (c.contact_id is not null and contact_id = c.contact_id) or engagement_id in (select id from public.engagements where lead_id = c.id)) then
  raise exception 'No se puede eliminar un cliente con obras vinculadas.';
 end if;
 if exists(select 1 from public.engagement_files where engagement_id in (select id from public.engagements where lead_id = c.id)) then
  raise exception 'No se puede eliminar un cliente con documentos en sus encargos.';
 end if;
 delete from public.lead_notes where lead_id = c.id;
 delete from public.engagements where lead_id = c.id;
 delete from public.leads where id = c.id;
end; $$;

create or replace function public.delete_job_cascade(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Sin permiso para eliminar obras.'; end if;
  perform 1 from public.jobs where id = p_id for update;
  if not found then raise exception 'La obra ya no existe.'; end if;
  if exists (select 1 from public.invoices where job_id = p_id)
    or exists (select 1 from public.expenses where job_id = p_id)
    or exists (select 1 from public.job_costs where job_id = p_id)
    or exists (select 1 from public.purchase_orders where job_id = p_id)
    or exists (select 1 from public.stock_movements where job_id = p_id)
  then raise exception 'La obra tiene historial económico. Archívala para conservarlo.'; end if;
  perform public.delete_job_cascade_internal(p_id);
end
$$;

commit;
