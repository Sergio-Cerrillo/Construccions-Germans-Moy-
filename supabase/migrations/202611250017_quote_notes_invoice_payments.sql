begin;

-- Notes use the existing terms column and are saved with the quote transaction.
create or replace function public.workspace_save_quote(p_quote jsonb,p_accept boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; notes text:=coalesce(p_quote->>'notes','');
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 if length(notes)>5000 then raise exception 'Las observaciones no pueden superar los 5000 caracteres'; end if;
 result:=public.save_quote(p_quote,p_accept);
 update public.quotes set terms=notes where id=result;
 return result;
end; $$;
create or replace function public.workspace_quote_header(p_id uuid,p_code text,p_notes text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 if nullif(btrim(p_code),'') is null or length(btrim(p_code))>50 or length(coalesce(p_notes,''))>5000 then raise exception 'Revisa el número y las observaciones'; end if;
 perform 1 from public.quotes where id=p_id for update;
 if not found then raise exception 'Presupuesto no encontrado'; end if;
 update public.quotes set code=btrim(p_code),terms=coalesce(p_notes,'') where id=p_id;
end; $$;

-- Saved invoices are pending payment; recording the first payment confirms them
-- in the same transaction, avoiding a second manual confirmation step.
create or replace function public.workspace_invoice_pay(p_id uuid,p_amount numeric,p_key uuid)
returns void language plpgsql security definer set search_path='' as $$
declare i public.invoices%rowtype; total numeric; paid numeric;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 select * into i from public.invoices where id=p_id for update;
 if not found or i.status not in ('draft','issued') or i.kind='credit' then raise exception 'Selecciona una factura pendiente de cobro o pago'; end if;
 if exists(select 1 from public.payments where idempotency_key=p_key) then return; end if;
 select round(sum(round(quantity*unit_price*(1-discount_percent/100),2))*(1-i.discount_percent/100),2)+sum(round(round(quantity*unit_price*(1-discount_percent/100),2)*(1-i.discount_percent/100)*tax_percent/100,2)) into total from public.invoice_lines where invoice_id=i.id;
 select coalesce(sum(amount),0) into paid from public.payments where invoice_id=i.id;
 if total is null or p_amount is null or p_amount<=0 or round(p_amount,2)<>p_amount or p_amount>round(total-paid,2) then raise exception 'El importe supera el saldo o no es válido'; end if;
 if i.status='draft' then update public.invoices set status='issued' where id=i.id; end if;
 insert into public.payments(invoice_id,amount,paid_on,direction,idempotency_key) values(i.id,p_amount,current_date,case when i.kind='incoming' then 'outgoing' else 'incoming' end,p_key);
end; $$;
do $migration$
declare definition text;
begin
 definition:=pg_get_functiondef('private.workspace_history()'::regprocedure);
 definition:=replace(definition,'Factura en borrador: ','Factura guardada: ');
 execute definition;
end;
$migration$;

revoke all on function public.workspace_save_quote(jsonb,boolean),public.workspace_quote_header(uuid,text,text) from public,anon;
grant execute on function public.workspace_save_quote(jsonb,boolean),public.workspace_quote_header(uuid,text,text) to authenticated;
commit;
