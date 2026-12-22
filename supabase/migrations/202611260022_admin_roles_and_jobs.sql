-- Keep existing identities and employee links. Former site managers retain employee access.
update public.profiles set role = 'admin' where role = 'director';
update public.profiles set role = 'worker' where role = 'site_manager';
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','worker'));

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_role() = 'admin', false);
$$;

alter table public.jobs add column archived_at timestamptz;

create function public.manage_job_archive(p_id uuid, p_archive boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Sin permiso para archivar obras.'; end if;
  update public.jobs set archived_at = case when p_archive then coalesce(archived_at, now()) else null end
  where id = p_id;
  if not found then raise exception 'La obra ya no existe.'; end if;
end
$$;

create function public.assign_job_team(p_id uuid, p_employees uuid[], p_expected uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare current_team uuid[];
begin
  if not private.is_admin() then raise exception 'Sin permiso para asignar personal.'; end if;
  perform 1 from public.jobs where id = p_id and archived_at is null for update;
  if not found then raise exception 'La obra está archivada o ya no existe.'; end if;
  select array(select employee_id from public.job_members where job_id = p_id order by employee_id) into current_team;
  if current_team is distinct from array(select distinct id from unnest(p_expected) as ids(id) order by id) then
    raise exception 'Otro usuario ha cambiado el equipo. Actualiza la obra antes de volver a guardar.';
  end if;
  if p_employees is null or exists (
    select 1 from unnest(p_employees) as ids(id)
    where id is null or (not (id = any(current_team)) and not exists (select 1 from public.employees e where e.id = ids.id and e.active))
  ) then raise exception 'Selecciona empleados activos.'; end if;
  delete from public.job_members where job_id = p_id and not (employee_id = any(p_employees));
  insert into public.job_members(job_id, employee_id)
  select distinct p_id, id from unnest(p_employees) as ids(id)
  where not (id = any(current_team)) order by id;
end
$$;

alter function public.delete_job_cascade(uuid) rename to delete_job_cascade_internal;
revoke all on function public.delete_job_cascade_internal(uuid) from public, anon, authenticated;

create function public.delete_job_cascade(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Sin permiso para eliminar obras.'; end if;
  perform 1 from public.jobs where id = p_id for update;
  if not found then raise exception 'La obra ya no existe.'; end if;
  if exists (select 1 from public.invoices where job_id = p_id)
    or exists (select 1 from public.job_costs where job_id = p_id)
    or exists (select 1 from public.purchase_orders where job_id = p_id)
    or exists (select 1 from public.stock_movements where job_id = p_id)
  then raise exception 'La obra tiene historial económico. Archívala para conservarlo.'; end if;
  perform public.delete_job_cascade_internal(p_id);
end
$$;

create or replace function public.delete_job(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.delete_job_cascade(p_id);
end
$$;

revoke all on function public.manage_job_archive(uuid,boolean), public.assign_job_team(uuid,uuid[],uuid[]), public.delete_job_cascade(uuid) from public, anon;
grant execute on function public.manage_job_archive(uuid,boolean), public.assign_job_team(uuid,uuid[],uuid[]), public.delete_job_cascade(uuid) to authenticated;

create function public.delete_empty_job(p_id uuid)
returns void language sql set search_path = '' as $$
  select public.delete_job_cascade(p_id);
$$;
revoke all on function public.delete_empty_job(uuid) from public, anon;
grant execute on function public.delete_empty_job(uuid) to authenticated;

create or replace function private.can_access_job(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (
    select 1 from public.job_members m
    join public.jobs j on j.id = m.job_id and j.archived_at is null
    join public.employees e on e.id = m.employee_id
    where m.job_id = target and e.profile_id = (select auth.uid())
      and e.active and private.current_role() = 'worker'
  );
$$;

create function public.workspace_invoice_discard(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Sin permiso para descartar borradores.'; end if;
  perform 1 from public.invoices where id = p_id and status = 'draft' and kind <> 'credit' for update;
  if not found or exists (select 1 from public.payments where invoice_id = p_id) then
    raise exception 'Solo puedes descartar un borrador sin movimientos.';
  end if;
  update public.invoices set status = 'void' where id = p_id;
end
$$;

revoke all on function public.workspace_invoice_discard(uuid) from public, anon;
grant execute on function public.workspace_invoice_discard(uuid) to authenticated;

create or replace function public.workspace_event_save(p_event jsonb)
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
 insert into public.calendar_events(id,title,lead_id,kind,starts_at,ends_at,notes,location,created_by,job_id,employee_id)
 values(result,btrim(p_event->>'title'),nullif(p_event->>'leadId','')::uuid,p_event->>'kind',(p_event->>'start')::timestamptz,(p_event->>'end')::timestamptz,coalesce(p_event->>'notes',''),coalesce(p_event->>'location',''),auth.uid(),nullif(p_event->>'jobId','')::uuid,nullif(p_event->>'employeeId','')::uuid)
 on conflict(id) do update set title=excluded.title,lead_id=excluded.lead_id,kind=excluded.kind,starts_at=excluded.starts_at,ends_at=excluded.ends_at,notes=excluded.notes,location=excluded.location,
 job_id=case when p_event ? 'jobId' then excluded.job_id else calendar_events.job_id end,
 employee_id=case when p_event ? 'employeeId' then excluded.employee_id else calendar_events.employee_id end;
 return result;
end; $$;
