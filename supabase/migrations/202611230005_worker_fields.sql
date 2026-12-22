begin;
drop function if exists public.provision_worker(uuid,uuid,text,text,text);
drop function if exists public.provision_worker(uuid,uuid,text,text);
-- Solo el backend puede provisionar cuentas; comprueba de nuevo al administrador.
create function public.provision_worker(actor uuid, user_id uuid, worker_name text, job_title text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare employee_id uuid;
begin
 if not exists(select 1 from public.profiles where id = actor and active and role in ('director','admin')) then
  raise exception 'Acceso denegado';
 end if;
 if length(trim(worker_name)) not between 2 and 120 then raise exception 'Nombre inválido'; end if;
 insert into public.profiles(id,display_name,role) values(user_id,trim(worker_name),'worker');
 insert into public.employees(profile_id,name,title)
 values(user_id,trim(worker_name),nullif(trim(job_title),'')) returning id into employee_id;
 return employee_id;
end;
$$;
revoke all on function public.provision_worker(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.provision_worker(uuid,uuid,text,text) to service_role;
commit;
