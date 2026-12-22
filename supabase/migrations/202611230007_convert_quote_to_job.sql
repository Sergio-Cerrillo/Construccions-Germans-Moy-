begin;
create or replace function public.convert_quote_to_job(p_quote_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  q public.quotes%rowtype;
  result uuid;
  sale numeric;
  cost numeric;
begin
  if not private.is_admin() then raise exception 'No tienes permiso para crear obras.'; end if;
  select * into q from public.quotes where id = p_quote_id for update;
  if not found then raise exception 'No se ha encontrado el presupuesto.'; end if;
  if q.status <> 'accepted' then raise exception 'Acepta el presupuesto antes de convertirlo en obra.'; end if;
  select id into result from public.jobs where quote_id = q.id;
  if found then return result; end if;
  select sum(quantity * unit_price) * (1 - q.discount_percent / 100), sum(quantity * unit_cost)
    into sale, cost from public.quote_lines where quote_id = q.id;
  if sale is null or sale <= 0 then raise exception 'El presupuesto debe tener partidas e importe positivo.'; end if;
  result := gen_random_uuid();
  insert into public.jobs(id, code, quote_id, contact_id, title, status, progress)
    values (result, 'OBR-' || result::text, q.id, q.contact_id, q.title, 'planning', 0);
  insert into public.job_financials(job_id, budget, planned_cost) values (result, sale, cost);
  insert into public.job_tasks(job_id, title) values (result, 'Visita de replanteo'), (result, 'Lista de entrega y garantías');
  return result;
end;
$$;
revoke all on function public.convert_quote_to_job(uuid) from public, anon;
grant execute on function public.convert_quote_to_job(uuid) to authenticated;
commit;
