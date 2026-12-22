-- Reparación para instalaciones que ya aplicaron la migración inicial.
-- La auditoría abarca IDs UUID y el ID booleano de company_settings.
begin;
alter table public.audit_log alter column record_id type text using record_id::text;
create or replace function private.audit_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.audit_log(actor_id,table_name,record_id,action)
    values (auth.uid(),tg_table_name,old.id::text,tg_op);
    return old;
  end if;
  insert into public.audit_log(actor_id,table_name,record_id,action)
  values (auth.uid(),tg_table_name,new.id::text,tg_op);
  return new;
end;
$$;
commit;
