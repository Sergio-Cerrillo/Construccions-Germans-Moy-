-- Cada usuario puede consultar su propio perfil para resolver su acceso.
-- No concede escritura ni permite cambiar el rol.
create policy self_read on public.profiles for select to authenticated
using (id = (select auth.uid()));
