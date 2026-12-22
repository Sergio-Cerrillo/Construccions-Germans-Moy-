begin;
create or replace function public.delete_client(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.leads%rowtype; bill text;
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
 select coalesce(nullif(btrim(code),''),'sin número') into bill
 from public.invoices where lead_id = c.id order by created_at limit 1;
 if found then
  raise exception 'La factura % sigue vinculada al cliente. Revisa la sección Facturas.', bill;
 end if;
 -- Preserve calendar entries, including past appointments.
 update public.calendar_events set lead_id = null where lead_id = c.id;
 delete from public.lead_notes where lead_id = c.id;
 delete from public.engagements where lead_id = c.id;
 delete from public.leads where id = c.id;
end; $$;
revoke all on function public.delete_client(uuid) from public, anon;
grant execute on function public.delete_client(uuid) to authenticated;
commit;
