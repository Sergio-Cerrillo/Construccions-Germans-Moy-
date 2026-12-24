begin;

-- Aun el alta de una ficha genera una referencia inmutable en labor_audit.
-- Una baja temporal (active = false) sigue siendo reversible desde la ficha.
alter table public.employees
  add column deleted_at timestamptz,
  add constraint employees_deleted_inactive check (deleted_at is null or not active);

alter policy admin_insert on public.employees
  with check (private.is_admin() and deleted_at is null);
alter policy admin_update on public.employees
  using (private.is_admin() and deleted_at is null)
  with check (private.is_admin() and deleted_at is null);

-- También protege contra un formulario de edición abierto antes de la eliminación.
create trigger deleted_employee_immutable before update on public.employees
  for each row when (old.deleted_at is not null) execute function private.labor_immutable();

create function public.delete_employee(p_id uuid, p_updated_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  employee public.employees;
  removed_at timestamptz;
begin
  if private.is_admin() is distinct from true then
    raise exception 'Solo Dirección puede eliminar empleados.';
  end if;
  select * into employee from public.employees where id = p_id for update;
  if not found or employee.deleted_at is not null then
    raise exception 'El empleado ya no está en la plantilla. Actualiza la lista.';
  end if;
  if employee.updated_at is distinct from p_updated_at then
    raise exception 'La ficha ha cambiado. Actualiza la lista y revísala antes de eliminarla.';
  end if;
  if employee.profile_id is not null then
    perform 1 from public.profiles
      where id = employee.profile_id and role = 'worker' and id <> auth.uid() for update;
    if not found then
      raise exception 'No se puede eliminar una cuenta de administración.';
    end if;
  end if;

  removed_at := clock_timestamp();
  perform private.labor_close_expired(removed_at, array[p_id]);
  if exists (select 1 from public.shifts where employee_id = p_id
             and ends_at is null and closed_by_request is null) then
    raise exception 'El empleado tiene una jornada abierta. Espera a que se registre la salida.';
  end if;

  -- La sesión y las políticas de acceso consultan profiles.active en cada operación.
  update public.profiles set active = false where id = employee.profile_id;
  update public.labor_report_grants set revoked_at = removed_at
    where recipient = employee.profile_id and revoked_at is null and expires_at > removed_at;
  update public.employees set active = false, deleted_at = removed_at where id = p_id;

  -- Mantener las obras terminadas y las citas pasadas tal como se registraron.
  delete from public.job_members m using public.jobs j
    where m.employee_id = p_id and j.id = m.job_id and j.archived_at is null
      and j.status in ('planning','active','paused');
  update public.job_tasks t set assigned_to = null from public.jobs j
    where t.assigned_to = p_id and not t.done and j.id = t.job_id and j.archived_at is null
      and j.status in ('planning','active','paused');
  update public.calendar_events set employee_id = null
    where employee_id = p_id and ends_at > removed_at;
end $$;
revoke all on function public.delete_employee(uuid,timestamptz) from public, anon;
grant execute on function public.delete_employee(uuid,timestamptz) to authenticated;

-- Si otra pantalla estaba asignando trabajo, comprobar el estado tras tomar el bloqueo.
create function private.check_employee_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if tg_table_name = 'job_tasks' then target := new.assigned_to;
  else target := new.employee_id;
  end if;
  if target is not null then
    perform 1 from public.employees where id = target and deleted_at is null for update;
    if not found then raise exception 'El empleado ya no está en la plantilla.'; end if;
  end if;
  return new;
end $$;
revoke all on function private.check_employee_assignment() from public, anon, authenticated;
create trigger employee_assignment before insert or update of employee_id on public.job_members
  for each row execute function private.check_employee_assignment();
create trigger employee_assignment before insert or update of assigned_to on public.job_tasks
  for each row execute function private.check_employee_assignment();
create trigger employee_assignment before insert or update of employee_id on public.calendar_events
  for each row execute function private.check_employee_assignment();
create trigger employee_assignment before insert on public.labor_schedules
  for each row execute function private.check_employee_assignment();
create trigger employee_assignment before insert on public.labor_holidays
  for each row execute function private.check_employee_assignment();

-- La agenda operativa deja de proyectar las ausencias. Los informes mantienen
-- las solicitudes originales, los fichajes y la auditoría con su empleado.
create or replace function public.labor_agenda(from_day date,to_day date) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if private.current_role() is null then raise exception 'Sin acceso'; end if;
 if to_day<from_day or to_day-from_day>366 then raise exception 'Intervalo inválido'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id','labor-'||a.id,'requestId',r.id,'employeeId',e.id,'title',case when a.kind='holiday' then 'Vacaciones' when a.kind='personal' then 'Permiso' else 'No disponible' end||' · '||e.name,'start',coalesce(a.starts_at,a.starts_on::timestamp at time zone coalesce(a.rules_snapshot->>'timezone','Europe/Madrid')),'end',coalesce(a.ends_at,(a.ends_on+1)::timestamp at time zone coalesce(a.rules_snapshot->>'timezone','Europe/Madrid'))-interval '1 millisecond','kind',case when a.kind='holiday' then 'Vacaciones' when a.kind='personal' then 'Permiso' else 'Ausencia' end,'labor',true,'jobId','','resource',''))
 from public.absences a join public.employees e on e.id=a.employee_id left join public.labor_requests r on r.absence_id=a.id
 where e.deleted_at is null and a.status='approved' and a.starts_on<=to_day and a.ends_on>=from_day and private.labor_access(e.id)),'[]');
end $$;

-- Conservar la carga de la migración 23 limitando los días calculados a la
-- fecha de eliminación para no generar incidencias por falta de fichaje.
create or replace function public.labor_load(from_day date,to_day date,employee_filter uuid default null) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare result jsonb; at_time timestamptz=statement_timestamp(); today date; ids uuid[];
begin
 if private.current_role() is null then raise exception 'Sin acceso'; end if;
 if from_day is null or to_day is null or to_day<from_day or to_day-from_day>366 then raise exception 'Selecciona un periodo de hasta 367 días'; end if;
 select array_agg(id) into ids from public.employees where private.labor_access(id) and (employee_filter is null or id=employee_filter);
 perform private.labor_close_expired(at_time,coalesce(ids,'{}'::uuid[]));
 return jsonb_build_object('server_now',at_time,'admin',private.is_admin(),
 'self_id',(select id from public.employees where profile_id=auth.uid()),
 'employees',coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object(
   'can_delete',private.is_admin() and e.deleted_at is null and
     (e.profile_id is null or exists(select 1 from public.profiles p where p.id=e.profile_id and p.role='worker' and p.id<>auth.uid())),
   'live',private.labor_day(e.id,(at_time at time zone coalesce((private.labor_schedule(e.id,current_date)).timezone,'Europe/Madrid'))::date,at_time),'last_event',(select id from public.labor_clock_events where employee_id=e.id order by recorded_at desc,id desc limit 1),'closed_shift',(select jsonb_build_object('id',s.id,'missing_out',s.missing_out) from public.shifts s
   where s.employee_id=e.id and (s.ends_at is not null or s.closed_by_request is not null)
     and (s.starts_at at time zone s.timezone)::date=(at_time at time zone s.timezone)::date
   order by s.starts_at desc limit 1),'open_shift',(select to_jsonb(s)||jsonb_build_object('cutoff',private.labor_cutoff(s.starts_at,s.timezone),'break_open',exists(select 1 from public.labor_breaks where shift_id=s.id and ends_at is null)) from public.shifts s where s.employee_id=e.id and ends_at is null and closed_by_request is null))) from public.employees e where e.id=any(ids)),'[]'),
 'days',coalesce((select jsonb_agg(private.labor_day(e.id,d::date,at_time))
   from public.employees e cross join lateral generate_series(from_day::timestamp,
     least(to_day,(e.deleted_at at time zone 'Europe/Madrid')::date)::timestamp,interval '1 day') d
   where e.id=any(ids)),'[]'),
 'shifts',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('breaks',(select coalesce(jsonb_agg(b),'[]') from public.labor_breaks b where b.shift_id=s.id),'corrections',(select coalesce(jsonb_agg(c order by created_at),'[]') from public.shift_corrections c where c.shift_id=s.id))) from public.shifts s left join lateral(select corrected_start,corrected_end from public.shift_corrections c where c.shift_id=s.id and c.break_id is null and c.request_id is not null order by c.created_at desc,c.id desc limit 1) effective on true where employee_id=any(ids) and coalesce(effective.corrected_start,s.starts_at)<((to_day+1)::timestamp at time zone 'Atlantic/Canary') and coalesce(effective.corrected_end,s.ends_at,at_time)>=from_day::timestamp at time zone 'Europe/Madrid'),'[]'),
 'requests',coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('absence',(select to_jsonb(a) from public.absences a where a.id=r.absence_id)) order by r.created_at desc) from public.labor_requests r where employee_id=any(ids) and ((r.created_at>=from_day::timestamp and r.created_at<(to_day+1)::timestamp) or r.status in ('pending','review','documentation') or exists(select 1 from public.absences a where a.id=r.absence_id and a.ends_on>=from_day and a.starts_on<=to_day))),'[]'),
 'schedules',coalesce((select jsonb_agg(s order by valid_from desc) from public.labor_schedules s where employee_id=any(ids)),'[]'),
 'holidays',coalesce((select jsonb_agg(h) from public.labor_holidays h where day between from_day and to_day and (h.employee_id is null or h.employee_id=any(ids))),'[]'),
 'ledger',coalesce((select jsonb_agg(l order by created_at) from public.labor_vacation_ledger l where employee_id=any(ids)),'[]'),
 'overtime',coalesce((select jsonb_agg(o) from public.labor_overtime o join public.shifts s on s.id=o.shift_id where employee_id=any(ids) and starts_at>=from_day::timestamp and starts_at<(to_day+1)::timestamp),'[]'),
 'notifications',coalesce((select jsonb_agg(n) from (select * from public.labor_notifications where recipient=auth.uid() order by created_at desc limit 50)n),'[]'),
 'audit',case when private.is_admin() then coalesce((select jsonb_agg(a) from(select * from public.labor_audit where employee_id=any(ids) and occurred_at>=from_day::timestamp and occurred_at<(to_day+1)::timestamp order by occurred_at desc limit 1000)a),'[]') else '[]'::jsonb end,
 'agenda',public.labor_agenda(from_day,to_day),
 'conflicts',case when private.is_admin() then coalesce((select jsonb_agg(jsonb_build_object('job_id',j.id,'title',j.title,'employee_id',m.employee_id,'absence_id',a.id)) from public.jobs j join public.job_members m on m.job_id=j.id join public.absences a on a.employee_id=m.employee_id and a.status='approved' and a.starts_on<=j.ends_on and a.ends_on>=j.starts_on where a.employee_id=any(ids) and j.starts_on<=to_day and j.ends_on>=from_day),'[]') else '[]'::jsonb end);
end $$;

commit;
