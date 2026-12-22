begin;

alter table public.lead_notes add column kind text not null default 'note';
alter table public.calendar_events add column lead_id uuid references public.leads(id);
alter table public.calendar_events add column notes text not null default '';
alter table public.calendar_events add column location text not null default '';
alter table public.calendar_events add column created_by uuid references public.profiles(id);
alter table public.invoices add column lead_id uuid references public.leads(id);
alter table public.invoices add column quote_id uuid references public.quotes(id);
create index calendar_events_lead on public.calendar_events(lead_id);
create index invoices_lead on public.invoices(lead_id);
create index invoices_quote on public.invoices(quote_id);
update public.invoices i set lead_id=q.lead_id, quote_id=q.id from public.jobs j join public.quotes q on q.id=j.quote_id where i.job_id=j.id;
update public.invoices i set lead_id=(select id from public.leads where contact_id=i.contact_id order by received_at limit 1) where lead_id is null;

create function public.workspace_quote_create(p_code text,p_title text,p_lead uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 if nullif(btrim(p_code),'') is null or length(btrim(p_code))>50 then raise exception 'Introduce el número de presupuesto'; end if;
 if nullif(btrim(p_title),'') is null or length(btrim(p_title))>150 then raise exception 'Introduce el nombre del trabajo'; end if;
 if p_lead is not null and not exists(select 1 from public.leads where id=p_lead) then raise exception 'Cliente no encontrado'; end if;
 insert into public.quotes(code,title,lead_id,contact_id,sections) values(btrim(p_code),btrim(p_title),p_lead,(select contact_id from public.leads where id=p_lead),'[{"id":"general","title":"Trabajos previstos"}]'::jsonb) returning id into result;
 return result;
end; $$;

create function public.workspace_quote_assign(p_quote uuid,p_lead uuid)
returns void language plpgsql security definer set search_path='' as $$
declare q public.quotes%rowtype; c public.leads%rowtype;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 select * into c from public.leads where id=p_lead for update;
 if not found then raise exception 'Cliente no encontrado'; end if;
 select * into q from public.quotes where id=p_quote for update;
 if not found then raise exception 'Presupuesto no encontrado'; end if;
 if q.lead_id is not null and q.lead_id<>c.id then raise exception 'El presupuesto ya pertenece a otro cliente'; end if;
 update public.quotes set lead_id=c.id,contact_id=c.contact_id where id=q.id;
end; $$;

create function public.workspace_client_update(p_id uuid,p_status text,p_note text default '')
returns void language plpgsql security definer set search_path='' as $$
declare c public.leads%rowtype; s text;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 s:=case p_status when 'Pendiente de contactar' then 'new' when 'En seguimiento' then 'contacted' when 'Cliente' then 'won' when 'Archivado' then 'lost' end;
 if s is null or length(p_note)>2000 then raise exception 'Revisa el estado y la observación'; end if;
 select * into c from public.leads where id=p_id for update;
 if not found then raise exception 'Cliente no encontrado'; end if;
 if c.status<>s then
  update public.leads set status=s where id=p_id;
  insert into public.lead_notes(lead_id,body,author_id,kind) values(p_id,'Estado actualizado: '||p_status,auth.uid(),'status');
 end if;
 if nullif(btrim(p_note),'') is not null then insert into public.lead_notes(lead_id,body,author_id) values(p_id,btrim(p_note),auth.uid()); end if;
end; $$;

create function public.workspace_client_documents(p_lead uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 perform 1 from public.leads where id=p_lead for update;
 if not found then raise exception 'Cliente no encontrado'; end if;
 select id into result from public.engagements where lead_id=p_lead and title='Documentos del cliente' order by created_at limit 1;
 if result is null then insert into public.engagements(lead_id,title) values(p_lead,'Documentos del cliente') returning id into result; end if;
 return result;
end; $$;

create function public.workspace_event_save(p_event jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid:=coalesce(nullif(p_event->>'id','')::uuid,gen_random_uuid());
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 if nullif(btrim(p_event->>'title'),'') is null or length(p_event->>'title')>150 or length(coalesce(p_event->>'notes',''))>2000 or length(coalesce(p_event->>'location',''))>250 then raise exception 'Revisa los datos del evento'; end if;
 if (p_event->>'kind') not in ('Visita','Llamada','Recordatorio') then raise exception 'Tipo de evento no válido'; end if;
 if nullif(p_event->>'start','') is null or nullif(p_event->>'end','') is null or (p_event->>'end')::timestamptz<=(p_event->>'start')::timestamptz then raise exception 'El fin debe ser posterior al inicio'; end if;
 if nullif(p_event->>'id','') is not null then
  perform 1 from public.calendar_events where id=result for update;
  if not found then raise exception 'El evento ya no existe'; end if;
 end if;
 insert into public.calendar_events(id,title,lead_id,kind,starts_at,ends_at,notes,location,created_by)
 values(result,btrim(p_event->>'title'),nullif(p_event->>'leadId','')::uuid,p_event->>'kind',(p_event->>'start')::timestamptz,(p_event->>'end')::timestamptz,coalesce(p_event->>'notes',''),coalesce(p_event->>'location',''),auth.uid())
 on conflict(id) do update set title=excluded.title,lead_id=excluded.lead_id,kind=excluded.kind,starts_at=excluded.starts_at,ends_at=excluded.ends_at,notes=excluded.notes,location=excluded.location;
 return result;
end; $$;
create function public.workspace_event_delete(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare e public.calendar_events%rowtype;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 select * into e from public.calendar_events where id=p_id for update;
 if not found then raise exception 'El evento ya no existe'; end if;
 if e.lead_id is not null then insert into public.lead_notes(lead_id,body,author_id,kind) values(e.lead_id,'Cita eliminada: '||e.title,auth.uid(),'event'); end if;
 delete from public.calendar_events where id=p_id;
end; $$;

create function public.workspace_invoice_save(p_draft jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid:=coalesce(nullif(p_draft->>'id','')::uuid,gen_random_uuid()); c public.leads%rowtype; customer uuid; q public.quotes%rowtype; existing public.invoices%rowtype; item jsonb; pos integer:=0; invoice_kind text:=coalesce(p_draft->>'kind','outgoing'); l uuid:=nullif(p_draft->>'leadId','')::uuid; quote_uuid uuid:=nullif(p_draft->>'quoteId','')::uuid; job_uuid uuid:=nullif(p_draft->>'jobId','')::uuid;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 if invoice_kind not in ('outgoing','incoming') then raise exception 'Tipo de factura no válido'; end if;
 if nullif(btrim(p_draft->>'code'),'') is null or length(p_draft->>'code')>50 or nullif(btrim(p_draft->>'description'),'') is null or length(p_draft->>'description')>200 then raise exception 'Revisa número y concepto'; end if;
 if nullif(p_draft->>'date','') is null or nullif(p_draft->>'due','') is null or (p_draft->>'due')::date<(p_draft->>'date')::date then raise exception 'Revisa las fechas'; end if;
 if jsonb_typeof(p_draft->'lines') is distinct from 'array' then raise exception 'Revisa las partidas'; end if;
 if jsonb_array_length(p_draft->'lines') not between 1 and 500 then raise exception 'Añade entre 1 y 500 partidas'; end if;
 if coalesce((p_draft->>'discount')::numeric,0) not between 0 and 100 then raise exception 'Revisa el descuento'; end if;
 select * into existing from public.invoices where id=result for update;
 if found and (existing.status<>'draft' or existing.kind<>invoice_kind or exists(select 1 from public.payments where invoice_id=result)) then raise exception 'Solo puedes editar un borrador sin pagos'; end if;
 if invoice_kind='outgoing' then
  if quote_uuid is not null then
   select * into q from public.quotes where id=quote_uuid for update;
   if not found or q.lead_id is null then raise exception 'Asigna primero el presupuesto a un cliente'; end if;
   if l is not null and l<>q.lead_id then raise exception 'El presupuesto pertenece a otro cliente'; end if;
   l:=q.lead_id;
  end if;
  if l is null and job_uuid is not null then select qs.lead_id into l from public.jobs j join public.quotes qs on qs.id=j.quote_id where j.id=job_uuid; end if;
  select * into c from public.leads where id=l for update;
  if not found then raise exception 'Selecciona un cliente'; end if;
  customer:=c.contact_id;
  if customer is null then
   insert into public.contacts(name,email,phone,kind) values(c.name,c.email,c.phone,'customer') returning id into customer;
   update public.leads set contact_id=customer where id=c.id;
  end if;
 else
  if nullif(btrim(p_draft->>'supplierName'),'') is null or length(p_draft->>'supplierName')>150 then raise exception 'Introduce el proveedor'; end if;
  if existing.id is not null then customer:=existing.contact_id; update public.contacts set name=btrim(p_draft->>'supplierName') where id=customer;
  else insert into public.contacts(name,kind) values(btrim(p_draft->>'supplierName'),'supplier') returning id into customer; end if;
  l:=null; quote_uuid:=null;
 end if;
 insert into public.invoices(id,code,job_id,lead_id,quote_id,contact_id,kind,status,issued_on,due_on,description,discount_percent,customer_snapshot)
 values(result,btrim(p_draft->>'code'),job_uuid,l,quote_uuid,customer,invoice_kind,'draft',(p_draft->>'date')::date,(p_draft->>'due')::date,btrim(p_draft->>'description'),coalesce((p_draft->>'discount')::numeric,0),(select jsonb_build_object('name',name,'email',email,'phone',phone,'address',address,'tax_id',tax_id) from public.contacts where id=customer))
 on conflict(id) do update set code=excluded.code,lead_id=excluded.lead_id,quote_id=excluded.quote_id,contact_id=excluded.contact_id,issued_on=excluded.issued_on,due_on=excluded.due_on,description=excluded.description,discount_percent=excluded.discount_percent,customer_snapshot=excluded.customer_snapshot;
 delete from public.invoice_lines where invoice_id=result;
 for item in select value from jsonb_array_elements(p_draft->'lines') loop
  if nullif(btrim(item->>'title'),'') is null or length(item->>'title')>2000 or nullif(btrim(item->>'unit'),'') is null then raise exception 'Revisa la descripción y unidad'; end if;
  insert into public.invoice_lines(invoice_id,position,title,quantity,unit,unit_price,discount_percent,tax_percent)
  values(result,pos,btrim(item->>'title'),(item->>'qty')::numeric,btrim(item->>'unit'),(item->>'price')::numeric,coalesce((item->>'discount')::numeric,0),(item->>'tax')::numeric);
  pos:=pos+1;
 end loop;
 return result;
end; $$;
create function public.workspace_invoice_issue(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare i public.invoices%rowtype;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 select * into i from public.invoices where id=p_id for update;
 if not found or i.status<>'draft' then raise exception 'Selecciona una factura en borrador'; end if;
 if not exists(select 1 from public.invoice_lines where invoice_id=i.id) then raise exception 'La factura no tiene partidas'; end if;
 update public.invoices set status='issued' where id=i.id;
end; $$;
create function public.workspace_invoice_pay(p_id uuid,p_amount numeric,p_key uuid)
returns void language plpgsql security definer set search_path='' as $$
declare i public.invoices%rowtype; total numeric; paid numeric;
begin
 if private.is_admin() is distinct from true then raise exception 'Sin permiso'; end if;
 select * into i from public.invoices where id=p_id for update;
 if not found or i.status<>'issued' or i.kind='credit' then raise exception 'Registra primero la factura'; end if;
 if exists(select 1 from public.payments where idempotency_key=p_key) then return; end if;
 select round(sum(round(quantity*unit_price*(1-discount_percent/100),2))*(1-i.discount_percent/100),2)+sum(round(round(quantity*unit_price*(1-discount_percent/100),2)*(1-i.discount_percent/100)*tax_percent/100,2)) into total from public.invoice_lines where invoice_id=i.id;
 select coalesce(sum(amount),0) into paid from public.payments where invoice_id=i.id;
 if p_amount is null or p_amount<=0 or round(p_amount,2)<>p_amount or p_amount>round(total-paid,2) then raise exception 'El importe supera el saldo o no es válido'; end if;
 insert into public.payments(invoice_id,amount,paid_on,direction,idempotency_key) values(i.id,p_amount,current_date,case when i.kind='incoming' then 'outgoing' else 'incoming' end,p_key);
end; $$;

-- A durable history lives with the client, independently of the current screen.
create function private.workspace_history() returns trigger language plpgsql security definer set search_path='' as $$
declare l uuid; message text; k text;
begin
 if tg_table_name='quotes' then
  l:=new.lead_id; k:='quote';
  if tg_op='INSERT' then message:='Presupuesto creado: '||new.code||' · '||new.title;
  elsif old.lead_id is distinct from new.lead_id then message:='Presupuesto asociado: '||new.code||' · '||new.title;
  elsif old.status is distinct from new.status then message:='Estado de presupuesto actualizado: '||new.code||' · '||case new.status when 'accepted' then 'Aceptado' when 'sent' then 'Enviado' when 'rejected' then 'Rechazado' when 'expired' then 'Caducado' else 'Borrador' end;
  else return new; end if;
 elsif tg_table_name='invoices' then
  l:=new.lead_id;k:='invoice';
  if tg_op='INSERT' then message:='Factura en borrador: '||new.code;
  elsif old.status is distinct from new.status then message:='Factura actualizada: '||new.code||' · '||case new.status when 'issued' then 'Confirmada' when 'void' then 'Anulada' else 'Borrador' end;
  else return new; end if;
 elsif tg_table_name='calendar_events' then
  l:=new.lead_id;k:='event';message:=case when tg_op='INSERT' then 'Cita programada: ' else 'Cita actualizada: ' end||new.title||' · '||to_char(new.starts_at at time zone 'Europe/Madrid','DD/MM/YYYY HH24:MI');
 end if;
 if l is not null then insert into public.lead_notes(lead_id,body,author_id,kind) values(l,message,auth.uid(),k); end if;
 return new;
end; $$;
create trigger workspace_history after insert or update on public.quotes for each row execute function private.workspace_history();
create trigger workspace_history after insert or update on public.invoices for each row execute function private.workspace_history();
create trigger workspace_history after insert or update on public.calendar_events for each row execute function private.workspace_history();

create function private.workspace_file_history() returns trigger language plpgsql security definer set search_path='' as $$
declare l uuid;
begin
 select lead_id into l from public.engagements where id=new.engagement_id;
 if l is not null then insert into public.lead_notes(lead_id,body,author_id,kind) values(l,'PDF externo adjuntado: '||new.title,auth.uid(),'document'); end if;
 return new;
end; $$;
create trigger workspace_history after insert on public.engagement_files for each row execute function private.workspace_file_history();


create function private.workspace_client_created() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.lead_notes(lead_id,body,author_id,kind) values(new.id,'Ficha de cliente creada',auth.uid(),'client');
 if nullif(btrim(new.message),'') is not null then insert into public.lead_notes(lead_id,body,author_id) values(new.id,new.message,auth.uid()); end if;
 return new;
end; $$;
create trigger workspace_created after insert on public.leads for each row execute function private.workspace_client_created();
create function private.workspace_payment_history() returns trigger language plpgsql security definer set search_path='' as $$
declare i public.invoices%rowtype;
begin
 select * into i from public.invoices where id=new.invoice_id;
 if i.lead_id is not null then insert into public.lead_notes(lead_id,body,author_id,kind) values(i.lead_id,'Cobro registrado: '||i.code||' · '||new.amount::text||' €',auth.uid(),'payment'); end if;
 return new;
end; $$;
create trigger workspace_history after insert on public.payments for each row execute function private.workspace_payment_history();

revoke all on function public.workspace_quote_create(text,text,uuid),public.workspace_quote_assign(uuid,uuid),public.workspace_client_update(uuid,text,text),public.workspace_client_documents(uuid),public.workspace_event_save(jsonb),public.workspace_event_delete(uuid),public.workspace_invoice_save(jsonb),public.workspace_invoice_issue(uuid),public.workspace_invoice_pay(uuid,numeric,uuid) from public,anon;
grant execute on function public.workspace_quote_create(text,text,uuid),public.workspace_quote_assign(uuid,uuid),public.workspace_client_update(uuid,text,text),public.workspace_client_documents(uuid),public.workspace_event_save(jsonb),public.workspace_event_delete(uuid),public.workspace_invoice_save(jsonb),public.workspace_invoice_issue(uuid),public.workspace_invoice_pay(uuid,numeric,uuid) to authenticated;
commit;
