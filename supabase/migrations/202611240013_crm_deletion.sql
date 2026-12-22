begin;

-- Deletion is atomic and available only to active administrators.
-- Keep restrictive foreign keys as the final guard against concurrent inserts.
create function public.delete_quote(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare q public.quotes%rowtype;
begin
 if private.is_admin() is distinct from true then raise exception 'No tienes permiso para eliminar presupuestos.'; end if;
 select * into q from public.quotes where id = p_id for update;
 if not found then raise exception 'El presupuesto ya no existe. Recarga la página.'; end if;
 if exists(select 1 from public.jobs where quote_id = q.id or (q.engagement_id is not null and engagement_id = q.engagement_id)) then
  raise exception 'No se puede eliminar un presupuesto vinculado a una obra.';
 end if;
 if exists(select 1 from public.quotes where previous_version_id = q.id) then
  raise exception 'Este presupuesto tiene versiones posteriores. Elimina primero esas versiones.';
 end if;
 delete from public.quote_lines where quote_id = q.id;
 delete from public.quotes where id = q.id;
end; $$;

create function public.delete_client(p_id uuid)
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
 if exists(select 1 from public.jobs where (c.contact_id is not null and contact_id = c.contact_id) or engagement_id in (select id from public.engagements where lead_id = c.id)) then
  raise exception 'No se puede eliminar un cliente con obras vinculadas.';
 end if;
 if exists(select 1 from public.engagement_files where engagement_id in (select id from public.engagements where lead_id = c.id)) then
  raise exception 'No se puede eliminar un cliente con documentos en sus encargos.';
 end if;
 delete from public.lead_notes where lead_id = c.id;
 delete from public.engagements where lead_id = c.id;
 delete from public.leads where id = c.id;
end; $$;

revoke all on function public.delete_quote(uuid), public.delete_client(uuid) from public, anon;
grant execute on function public.delete_quote(uuid), public.delete_client(uuid) to authenticated;
commit;
