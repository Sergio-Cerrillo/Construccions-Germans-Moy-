begin;

-- Install only. Nothing is deleted until an administrator confirms a specific invoice.
create or replace function public.delete_test_invoice(
  p_id uuid, p_updated_at timestamptz, p_paid numeric, p_confirmation text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.invoices%rowtype;
  paid numeric;
  display_code text;
begin
  if private.is_admin() is distinct from true then
    raise exception 'Solo administración puede eliminar facturas de prueba.';
  end if;
  select * into target from public.invoices where id = p_id for update;
  if not found or target.updated_at is distinct from p_updated_at then
    raise exception 'La factura ha cambiado o ya no existe. Actualiza la lista.';
  end if;
  if target.kind <> 'outgoing' or exists (
    select 1 from public.invoices where original_invoice_id = p_id
  ) then
    raise exception 'Solo se pueden eliminar facturas de venta sin rectificativas vinculadas.';
  end if;

  perform 1 from public.payments where invoice_id = p_id for update;
  select coalesce(sum(amount),0) into paid from public.payments where invoice_id = p_id;
  if paid is distinct from p_paid then
    raise exception 'Los cobros han cambiado. Actualiza la ficha antes de continuar.';
  end if;
  if target.status = 'issued' or paid > 0 then
    -- Match documentNumber() for legacy generated references.
    display_code := coalesce(nullif(btrim(target.code), ''), 'Sin número');
    if display_code ~* '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' then
      display_code := 'Sin número';
    end if;
    if btrim(p_confirmation) is distinct from ('PRUEBA ' || display_code) then
      raise exception 'Confirma que es una factura de prueba escribiendo PRUEBA y su número.';
    end if;
  elsif target.status not in ('draft','void') then
    raise exception 'Este estado no permite eliminar la factura.';
  end if;
  delete from public.payments where invoice_id = p_id;
  delete from public.invoice_lines where invoice_id = p_id;
  delete from public.invoices where id = p_id;
end;
$$;
revoke all on function public.delete_test_invoice(uuid,timestamptz,numeric,text) from public, anon;
grant execute on function public.delete_test_invoice(uuid,timestamptz,numeric,text) to authenticated;
commit;
