begin;
alter table public.invoices add column if not exists discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100);
alter table public.invoice_lines add column if not exists unit text not null default 'ud';
alter table public.invoice_lines add column if not exists discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100);
create or replace function public.save_invoice_draft(p_draft jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs%rowtype;
  existing public.invoices%rowtype;
  customer public.contacts%rowtype;
  lead public.leads%rowtype;
  item jsonb;
  result uuid := (p_draft->>'id')::uuid;
  customer_id uuid;
  position integer := 0;
begin
  if private.is_admin() is distinct from true then raise exception 'No tienes permiso para guardar facturas.'; end if;
  select * into j from public.jobs where id = (p_draft->>'jobId')::uuid for update;
  if not found then raise exception 'No se ha encontrado la obra.'; end if;
  select * into existing from public.invoices where id = result for update;
  if found and (existing.status <> 'draft' or existing.kind <> 'outgoing' or existing.job_id is distinct from j.id) then raise exception 'Solo se puede editar un borrador de esta obra.'; end if;
  if exists(select 1 from public.payments where invoice_id = result) then raise exception 'No se puede modificar una factura con pagos.'; end if;
  if nullif(btrim(p_draft->>'description'), '') is null or length(p_draft->>'description') > 200 then raise exception 'Revisa el concepto.'; end if;
  if nullif(p_draft->>'date', '') is null or nullif(p_draft->>'due', '') is null then raise exception 'Revisa las fechas.'; end if;
  if jsonb_typeof(p_draft->'lines') is distinct from 'array' then raise exception 'Revisa las partidas.'; end if;
  if jsonb_array_length(p_draft->'lines') not between 1 and 500 then raise exception 'Añade entre 1 y 500 partidas.'; end if;
  customer_id := j.contact_id;
  if customer_id is null then
    select l.* into lead from public.leads l join public.quotes q on q.lead_id = l.id where q.id = j.quote_id for update of l;
    if not found then raise exception 'La obra no tiene un cliente vinculado.'; end if;
    customer_id := lead.contact_id;
    if customer_id is null then
      insert into public.contacts(name,email,phone,kind) values (lead.name,lead.email,lead.phone,'customer') returning id into customer_id;
      update public.leads set contact_id = customer_id where id = lead.id;
    end if;
    update public.jobs set contact_id = customer_id where id = j.id;
    update public.quotes set contact_id = customer_id where id = j.quote_id and contact_id is null;
  end if;
  select * into customer from public.contacts where id = customer_id;
  insert into public.invoices(id,code,job_id,contact_id,kind,status,issued_on,due_on,description,customer_snapshot,discount_percent)
  values (result,'BOR-' || result::text,j.id,customer_id,'outgoing','draft',(p_draft->>'date')::date,(p_draft->>'due')::date,btrim(p_draft->>'description'),jsonb_build_object('name',customer.name,'email',customer.email,'phone',customer.phone,'address',customer.address,'tax_id',customer.tax_id),coalesce((p_draft->>'discount')::numeric,0))
  on conflict (id) do update set issued_on = excluded.issued_on, due_on = excluded.due_on, description = excluded.description, discount_percent = excluded.discount_percent;
  delete from public.invoice_lines where invoice_id = result;
  for item in select value from jsonb_array_elements(p_draft->'lines') loop
    if nullif(btrim(item->>'title'),'') is null or length(item->>'title') > 2000 or nullif(btrim(item->>'unit'),'') is null or length(item->>'unit') > 30 then raise exception 'Revisa la descripción y la unidad.'; end if;
    insert into public.invoice_lines(invoice_id,position,title,quantity,unit,unit_price,discount_percent,tax_percent)
    values(result,position,btrim(item->>'title'),(item->>'qty')::numeric,btrim(item->>'unit'),(item->>'price')::numeric,coalesce((item->>'discount')::numeric,0),(item->>'tax')::numeric);
    position := position + 1;
  end loop;
  return result;
end;
$$;
revoke all on function public.save_invoice_draft(jsonb) from public, anon;
grant execute on function public.save_invoice_draft(jsonb) to authenticated;
commit;
