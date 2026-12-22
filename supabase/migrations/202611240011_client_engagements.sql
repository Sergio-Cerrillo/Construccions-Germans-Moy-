begin;
create table public.engagements (
 id uuid primary key default gen_random_uuid(), lead_id uuid not null references public.leads(id),
 title text not null check (length(btrim(title)) between 1 and 150), created_at timestamptz not null default now()
);
alter table public.engagements enable row level security;
grant select,insert,update on public.engagements to authenticated;
create policy engagements_admin on public.engagements for all to authenticated using (private.is_admin()) with check (private.is_admin());
alter table public.quotes add column engagement_id uuid references public.engagements(id);
alter table public.jobs add column engagement_id uuid references public.engagements(id);
-- Existing relationships are preserved; no unrelated projects are merged by name.
insert into public.engagements(id,lead_id,title,created_at) select id,lead_id,title,created_at from public.quotes where lead_id is not null;
update public.quotes set engagement_id=id where lead_id is not null;
update public.jobs j set engagement_id=q.engagement_id from public.quotes q where j.quote_id=q.id;
create unique index jobs_one_per_engagement on public.jobs(engagement_id) where engagement_id is not null;
create index engagements_lead_idx on public.engagements(lead_id);
create index quotes_engagement_idx on public.quotes(engagement_id);
create table public.engagement_files (
 id uuid primary key default gen_random_uuid(), engagement_id uuid not null references public.engagements(id),
 title text not null, author text not null, document_date date not null,
 object_path text not null unique, size_bytes integer not null check(size_bytes between 1 and 10485760),
 created_at timestamptz not null default now()
);
alter table public.engagement_files enable row level security;
grant select,insert on public.engagement_files to authenticated;
create policy engagement_files_admin on public.engagement_files for all to authenticated using(private.is_admin()) with check(private.is_admin());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('engagement-documents','engagement-documents',false,10485760,array['application/pdf']) on conflict(id) do nothing;
create policy engagement_pdf_read on storage.objects for select to authenticated using(bucket_id='engagement-documents' and private.is_admin());
create policy engagement_pdf_insert on storage.objects for insert to authenticated with check(bucket_id='engagement-documents' and private.is_admin());
create policy engagement_pdf_cleanup on storage.objects for delete to authenticated using(bucket_id='engagement-documents' and private.is_admin());
create or replace function public.create_engagement_quote(p_lead uuid,p_title text,p_code text,p_engagement uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare e uuid := p_engagement; result uuid;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 if nullif(btrim(p_code),'') is null or length(p_code)>50 then raise exception 'Introduce el número de presupuesto'; end if;
 if nullif(btrim(p_title),'') is null or length(p_title)>150 then raise exception 'Introduce el nombre del trabajo'; end if;
 if e is null then insert into public.engagements(lead_id,title) values(p_lead,btrim(p_title)) returning id into e;
 elsif not exists(select 1 from public.engagements where id=e and lead_id=p_lead) then raise exception 'El encargo no pertenece al cliente'; end if;
 insert into public.quotes(code,title,lead_id,engagement_id,contact_id) select btrim(p_code),btrim(p_title),p_lead,e,contact_id from public.leads where id=p_lead returning id into result;
 if result is null then raise exception 'Cliente no encontrado'; end if;
 return result;
end; $$;
revoke all on function public.create_engagement_quote(uuid,text,text,uuid) from public,anon;
grant execute on function public.create_engagement_quote(uuid,text,text,uuid) to authenticated;
create or replace function public.convert_quote_to_job(p_quote_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare q public.quotes%rowtype; result uuid; sale numeric; cost numeric;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 select * into q from public.quotes where id=p_quote_id for update;
 if not found or q.status<>'accepted' then raise exception 'Acepta el presupuesto antes de crear la obra'; end if;
 if q.engagement_id is not null then
  perform 1 from public.engagements where id=q.engagement_id for update;
  select id into result from public.jobs where engagement_id=q.engagement_id;
 else select id into result from public.jobs where quote_id=q.id; end if;
 if result is not null then return result; end if;
 select sum(t.base),sum(t.cost) into sale,cost from (
  select round(sum(l.quantity*l.unit_price*(1-l.discount_percent/100))*(1-p.discount_percent/100),2) base,
   sum(l.quantity*l.unit_cost) cost from public.quotes p join public.quote_lines l on l.quote_id=p.id
   where p.status='accepted' and (p.id=q.id or (q.engagement_id is not null and p.engagement_id=q.engagement_id)) group by p.id
 ) t;
 if sale is null or sale<=0 then raise exception 'El importe debe ser positivo'; end if;
 result:=gen_random_uuid();
 insert into public.jobs(id,code,quote_id,engagement_id,contact_id,title,status,progress)
 values(result,'OBR-'||result::text,q.id,q.engagement_id,q.contact_id,coalesce((select title from public.engagements where id=q.engagement_id),q.title),'planning',0);
 insert into public.job_financials(job_id,budget,planned_cost) values(result,sale,cost);
 insert into public.job_tasks(job_id,title) values(result,'Visita de replanteo'),(result,'Lista de entrega y garantías');
 return result;
end; $$;
commit;
