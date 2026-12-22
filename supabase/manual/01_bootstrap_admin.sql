-- Ejecutar DESPUÉS de crear/invitar el usuario en Supabase Authentication.
-- Sustituir el email. Solo SQL Editor (postgres), nunca desde el navegador.
begin;
do $$
declare user_id uuid;
begin
  select id into strict user_id from auth.users where lower(email) = lower('projectesgermansmoya@gmail.com');
  insert into public.profiles(id,display_name,role)
  values (user_id,'Administrador','admin');
end;
$$;
insert into public.company_settings(id,name) values (true,'Construccions Germans Moyà');
commit;
-- Si el email no existe, falla todo: crear primero el usuario de Auth.
