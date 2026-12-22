begin;
alter table public.invoices add column if not exists notes text not null default '';
create or replace function public.workspace_invoice_save_with_notes(p_draft jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; invoice_notes text:=coalesce(p_draft->>'notes','');
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 if length(invoice_notes)>5000 then raise exception 'Las observaciones no pueden superar los 5000 caracteres'; end if;
 result:=public.workspace_invoice_save(p_draft);
 update public.invoices set notes=invoice_notes where id=result;
 return result;
end; $$;
create or replace function public.workspace_invoice_notes(p_id uuid,p_notes text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 if length(coalesce(p_notes,''))>5000 then raise exception 'Las observaciones no pueden superar los 5000 caracteres'; end if;
 perform 1 from public.invoices where id=p_id for update;
 if not found then raise exception 'Factura no encontrada'; end if;
 update public.invoices set notes=coalesce(p_notes,'') where id=p_id;
end; $$;
revoke all on function public.workspace_invoice_save_with_notes(jsonb),public.workspace_invoice_notes(uuid,text) from public,anon;
grant execute on function public.workspace_invoice_save_with_notes(jsonb),public.workspace_invoice_notes(uuid,text) to authenticated;
commit;
