begin;
create table public.labor_permission_rules(
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name))>=3),
 valid_from date not null,valid_to date,procedure text not null check(procedure in ('communication','verification','approval')),
 paid boolean not null,duration numeric check(duration>0),unit text check(unit in ('hours','calendar_days','working_days')),
 legal_reference text not null,requirements text,agreement text,created_by uuid not null references public.profiles,
 created_at timestamptz not null default now(),check(valid_to is null or valid_to>=valid_from)
);
create table public.labor_attachments(
 id uuid primary key default gen_random_uuid(),request_id uuid not null references public.labor_requests,
 employee_id uuid not null references public.employees,object_path text not null unique,name text not null,
 mime_type text not null check(mime_type in ('application/pdf','image/png','image/jpeg')),
 size_bytes bigint not null check(size_bytes between 1 and 10485760),created_by uuid not null references public.profiles,
 expires_on date not null default(current_date+365),deleted_at timestamptz,created_at timestamptz not null default now()
);
create table public.labor_deliveries(
 id uuid primary key default gen_random_uuid(),employee_id uuid not null references public.employees,
 period date not null check(extract(day from period)=1),snapshot jsonb not null,recipient uuid not null references public.profiles,
 delivered_by uuid not null references public.profiles,delivered_at timestamptz not null default now(),acknowledged_at timestamptz,
 unique(employee_id,period)
);
do $$ declare t text;begin
 foreach t in array array['labor_permission_rules','labor_attachments','labor_deliveries'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create trigger labor_history after insert or update or delete on public.%I for each row execute function private.labor_audit()',t);
 end loop;
end $$;
create policy labor_read on public.labor_permission_rules for select to authenticated using(private.current_role() is not null);
create policy labor_read on public.labor_attachments for select to authenticated using(private.labor_access(employee_id) and deleted_at is null);
create policy labor_read on public.labor_deliveries for select to authenticated using(private.labor_access(employee_id));
create trigger labor_immutable before update or delete on public.labor_permission_rules for each row execute function private.labor_immutable();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('labor-documents','labor-documents',false,10485760,array['application/pdf','image/png','image/jpeg']) on conflict(id) do nothing;
create policy labor_file_read on storage.objects for select to authenticated using(bucket_id='labor-documents' and exists(select 1 from public.labor_attachments a where object_path=name and deleted_at is null and private.labor_access(employee_id)));
create policy labor_file_insert on storage.objects for insert to authenticated with check(bucket_id='labor-documents' and exists(select 1 from public.labor_requests r where private.labor_access(r.employee_id) and split_part(name,'/',1)=r.employee_id::text and split_part(name,'/',2)=r.id::text and r.kind<>'sick'));
create policy labor_file_delete on storage.objects for delete to authenticated using(bucket_id='labor-documents' and private.is_admin());
-- Wrap existing guarded operations, retaining their access checks and transactions.
alter function public.labor_request(jsonb,uuid) rename to labor_request_base;
revoke all on function public.labor_request_base(jsonb,uuid) from public,anon,authenticated;
create function public.labor_request(doc jsonb,key uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare r uuid; existing uuid; rule public.labor_permission_rules;
begin
 select id into existing from public.labor_requests where idempotency_key=key;
 if existing is not null then return public.labor_request_base(doc,key); end if;
 if doc->>'kind'='personal' and nullif(doc->>'permission_id','') is not null then
  select * into rule from public.labor_permission_rules where id=(doc->>'permission_id')::uuid and valid_from<=(doc->>'start')::date and (valid_to is null or valid_to>=(doc->>'end')::date);
  if rule.id is null then raise exception 'Tipo de permiso no vigente para ese periodo'; end if;
 end if;
 r=public.labor_request_base(doc,key);
 if rule.id is not null then
  update public.absences set paid=rule.paid,rules_snapshot=rules_snapshot||jsonb_build_object('permission',to_jsonb(rule)),status=case when rule.procedure='communication' and nullif(doc->>'replace_id','') is null then 'approved' else status end where id=(select absence_id from public.labor_requests where id=r);
  if rule.procedure='communication' and nullif(doc->>'replace_id','') is null then update public.labor_requests set status='communicated' where id=r and status='pending'; end if;
 end if;
 return r;
end $$;
create function public.labor_support(action text,doc jsonb) returns void language plpgsql security definer set search_path='' as $$
declare r public.labor_requests; a public.labor_attachments; e public.employees; period date; entry public.labor_deliveries; snap jsonb;
begin
 if private.current_role() is null then raise exception 'Sin acceso'; end if;
 if action='permission' then
  if not private.is_admin() then raise exception 'Sin permiso'; end if;
  insert into public.labor_permission_rules(name,valid_from,valid_to,procedure,paid,duration,unit,legal_reference,requirements,agreement,created_by)
  values(doc->>'name',(doc->>'valid_from')::date,nullif(doc->>'valid_to','')::date,doc->>'procedure',(doc->>'paid')::boolean,nullif(doc->>'duration','')::numeric,doc->>'unit',doc->>'legal_reference',doc->>'requirements',doc->>'agreement',auth.uid());
 elsif action='attachment' then
  select * into r from public.labor_requests where id=(doc->>'request_id')::uuid;
  if r.id is null or not private.labor_access(r.employee_id) or r.kind='sick' then raise exception 'Documento no autorizado. No se requieren partes médicos de IT.'; end if;
  if split_part(doc->>'object_path','/',1)<>r.employee_id::text or split_part(doc->>'object_path','/',2)<>r.id::text then raise exception 'Ruta no autorizada'; end if;
  if not exists(select 1 from storage.objects where bucket_id='labor-documents' and name=doc->>'object_path') then raise exception 'El archivo no se ha almacenado'; end if;
  insert into public.labor_attachments(request_id,employee_id,object_path,name,mime_type,size_bytes,created_by) values(r.id,r.employee_id,doc->>'object_path',left(doc->>'name',180),doc->>'mime_type',(doc->>'size_bytes')::bigint,auth.uid()) on conflict(object_path) do nothing;
 elsif action='document_access' then
  select * into a from public.labor_attachments where id=(doc->>'id')::uuid and deleted_at is null;
  if a.id is null or not private.labor_access(a.employee_id) then raise exception 'Sin acceso'; end if;
  insert into public.labor_audit(employee_id,actor_id,entity,entity_id,operation,after_data) values(a.employee_id,auth.uid(),'document_access',a.id,'READ',jsonb_build_object('purpose','authenticated_download'));
 elsif action='delete_attachment' then
  if not private.is_admin() then raise exception 'Sin permiso'; end if;
  if length(trim(coalesce(doc->>'reason','')))<3 then raise exception 'Indica el motivo de eliminación'; end if;
  update public.labor_attachments set deleted_at=now() where id=(doc->>'id')::uuid and deleted_at is null returning * into a;
  if a.id is not null then insert into public.labor_audit(employee_id,actor_id,entity,entity_id,operation,after_data) values(a.employee_id,auth.uid(),'document_erasure',a.id,'DELETE',doc); end if;
 elsif action='delivery' then
  if not private.is_admin() then raise exception 'Sin permiso'; end if;
  select * into e from public.employees where id=(doc->>'employee_id')::uuid for update;
  period=(doc->>'period')::date;
  if e.profile_id is null or extract(day from period)<>1 or period+interval '1 month'>current_date then raise exception 'Selecciona un mes finalizado y un empleado con cuenta'; end if;
  select jsonb_agg(private.labor_day(e.id,d::date,statement_timestamp())) into snap from generate_series(period::timestamp,(period+interval '1 month - 1 day')::timestamp,interval '1 day') d;
  insert into public.labor_deliveries(employee_id,period,snapshot,recipient,delivered_by) values(e.id,period,snap,e.profile_id,auth.uid()) on conflict on constraint labor_deliveries_employee_id_period_key do nothing;
  if found then insert into public.labor_notifications(recipient,message) values(e.profile_id,'Resumen mensual disponible: '||period::text); end if;
 elsif action='acknowledge' then
  update public.labor_deliveries set acknowledged_at=coalesce(acknowledged_at,now()) where id=(doc->>'id')::uuid and recipient=auth.uid();
 elsif action='notification' then
  update public.labor_notifications set read_at=coalesce(read_at,now()) where recipient=auth.uid();
 else raise exception 'Acción no disponible'; end if;
end $$;
revoke all on function public.labor_request(jsonb,uuid),public.labor_support(text,jsonb) from public,anon;
grant execute on function public.labor_request(jsonb,uuid),public.labor_support(text,jsonb) to authenticated;
commit;
