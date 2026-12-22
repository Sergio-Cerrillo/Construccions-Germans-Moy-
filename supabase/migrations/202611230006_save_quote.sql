-- Guarda cabecera, partidas y aceptación como una única transacción.
begin;
create or replace function public.save_quote(p_quote jsonb, p_accept boolean default false)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  target public.quotes%rowtype;
  item jsonb;
  quote_id uuid := (p_quote->>'id')::uuid;
begin
  if not private.is_admin() then raise exception 'No tienes permiso para guardar presupuestos.'; end if;
  select * into target from public.quotes where id = quote_id for update;
  if not found then raise exception 'No se ha encontrado el presupuesto.'; end if;
  if target.status = 'accepted' then raise exception 'El presupuesto ya está aceptado y no se puede modificar.'; end if;
  if nullif(btrim(p_quote->>'title'), '') is null or length(p_quote->>'title') > 150 then raise exception 'Revisa el nombre del proyecto.'; end if;
  if jsonb_typeof(p_quote->'lines') is distinct from 'array' then raise exception 'Revisa las partidas.'; end if;
  if jsonb_array_length(p_quote->'lines') = 0 then raise exception 'Añade al menos una partida.'; end if;
  if jsonb_array_length(p_quote->'lines') > 500 then raise exception 'Demasiadas partidas.'; end if;
  update public.quotes set title = btrim(p_quote->>'title'), discount_percent = (p_quote->>'discount')::numeric,
    tax_percent = (p_quote->>'tax')::numeric,
    status = case when p_accept then 'accepted' else target.status end,
    accepted_at = case when p_accept then now() else target.accepted_at end
  where id = quote_id;
  delete from public.quote_lines where public.quote_lines.quote_id = target.id;
  for item in select value from jsonb_array_elements(p_quote->'lines') loop
    if nullif(btrim(item->>'title'), '') is null or nullif(btrim(item->>'unit'), '') is null then raise exception 'Revisa la descripción y la unidad de cada partida.'; end if;
    insert into public.quote_lines(quote_id, position, chapter, title, quantity, unit, unit_cost, unit_price)
    values (target.id, (select count(*) from public.quote_lines where public.quote_lines.quote_id = target.id),
      item->>'chapter', btrim(item->>'title'), (item->>'qty')::numeric, btrim(item->>'unit'), (item->>'cost')::numeric, (item->>'price')::numeric);
  end loop;
  if p_accept and (select sum(quantity * unit_price) from public.quote_lines where public.quote_lines.quote_id = target.id) <= 0 then
    raise exception 'El presupuesto debe tener un importe mayor que cero para aceptarlo.';
  end if;
  return target.id;
end;
$$;
revoke all on function public.save_quote(jsonb, boolean) from public, anon;
grant execute on function public.save_quote(jsonb, boolean) to authenticated;
commit;
