begin;
create function public.delete_job(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare j public.jobs%rowtype;
begin
 if private.is_admin() is distinct from true then raise exception 'No tienes permiso para eliminar obras.'; end if;
 select * into j from public.jobs where id = p_id for update;
 if not found then raise exception 'La obra ya no existe. Recarga la página.'; end if;
 if exists(select 1 from public.invoices where job_id = j.id) then
  raise exception 'La obra tiene facturas vinculadas. Márcala como Entregada para conservar su historial.';
 end if;
 if exists(select 1 from public.purchase_orders where job_id = j.id)
 or exists(select 1 from public.stock_movements where job_id = j.id)
 or exists(select 1 from public.job_costs where job_id = j.id)
 or exists(select 1 from public.work_reports where job_id = j.id) then
  raise exception 'La obra tiene compras, movimientos de almacén, costes o partes vinculados. Márcala como Entregada para conservar su historial.';
 end if;
 if exists(select 1 from public.documents where job_id = j.id) then
  raise exception 'La obra tiene documentos vinculados. Márcala como Entregada para conservar su historial.';
 end if;
 delete from public.calendar_events where job_id = j.id;
 delete from public.job_tasks where job_id = j.id;
 delete from public.job_entries where job_id = j.id;
 delete from public.job_members where job_id = j.id;
 delete from public.job_financials where job_id = j.id;
 delete from public.jobs where id = j.id;
end; $$;
revoke all on function public.delete_job(uuid) from public, anon;
grant execute on function public.delete_job(uuid) to authenticated;
commit;
