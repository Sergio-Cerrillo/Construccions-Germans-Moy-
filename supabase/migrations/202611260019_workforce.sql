-- Gestión laboral integrada. No ejecuta cambios contra Supabase remoto.
begin;
alter table public.employees add column department text, add column team text, add column workplace text;
alter table public.shifts add column timezone text not null default 'Europe/Madrid', add column schedule_snapshot jsonb not null default '{}', add column closed_by_request uuid;
-- Two real server events can share the same timestamp resolution; retain a zero-length session.
alter table public.shifts drop constraint shifts_check;
alter table public.shifts add constraint shifts_check check(ends_at is null or ends_at>=starts_at);
alter table public.absences add column starts_at timestamptz, add column ends_at timestamptz, add column units numeric(8,3) not null default 0, add column paid boolean not null default false, add column rules_snapshot jsonb not null default '{}';
alter table public.absences add constraint absence_partial check ((starts_at is null and ends_at is null) or (starts_at is not null and ends_at > starts_at));

create table public.labor_schedule_templates(
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name))>=3),week jsonb not null,
 created_by uuid not null references public.profiles,created_at timestamptz not null default now()
);
alter table public.labor_schedule_templates enable row level security;
revoke all on public.labor_schedule_templates from public,anon,authenticated;
grant select on public.labor_schedule_templates to authenticated;
create policy labor_read on public.labor_schedule_templates for select to authenticated using(private.current_role() is not null);

create table public.labor_schedules (
 id uuid primary key default gen_random_uuid(), employee_id uuid not null references public.employees,
 valid_from date not null, timezone text not null check(timezone in ('Europe/Madrid','Atlantic/Canary')),
 -- ISO weekday => ordered [start minute,end minute] pairs. End can exceed 1440 for overnight work.
 week jsonb not null, contract_kind text not null check(contract_kind in ('full','part')),
 annual_hours numeric check(annual_hours>0), vacation_days numeric not null check(vacation_days>0),
 vacation_basis text not null check(vacation_basis in ('calendar','working')), agreement text,
 paid_break boolean not null default false, reason text not null check(length(trim(reason))>=3),
 created_by uuid not null references public.profiles, created_at timestamptz not null default now(),
 unique(employee_id,valid_from), check(vacation_basis<>'calendar' or vacation_days>=30)
);
create table public.labor_holidays (
 id uuid primary key default gen_random_uuid(), day date not null, name text not null,
 employee_id uuid references public.employees, workplace text, created_by uuid not null references public.profiles,
 created_at timestamptz not null default now()
);
create index labor_holidays_day on public.labor_holidays(day);
create table public.labor_requests (
 id uuid primary key default gen_random_uuid(), employee_id uuid not null references public.employees,
 kind text not null check(kind in ('holiday','sick','personal','other','correction','cancellation')),
 absence_id uuid unique references public.absences, shift_id uuid references public.shifts,
 target_id uuid references public.labor_requests, payload jsonb not null default '{}',
 status text not null default 'pending' check(status in ('pending','review','documentation','approved','rejected','cancelled','communicated')),
 reason text not null default '' check(length(reason)<=2000), resolution text, proposal jsonb,
 actor_id uuid not null references public.profiles, reviewed_by uuid references public.profiles,
 reviewed_at timestamptz, created_at timestamptz not null default now(),
 idempotency_key uuid not null unique
);
create index labor_requests_employee_date on public.labor_requests(employee_id,created_at desc);
create index labor_requests_pending on public.labor_requests(status) where status in ('pending','review','documentation');
create table public.labor_breaks (
 id uuid primary key default gen_random_uuid(), shift_id uuid not null references public.shifts,
 starts_at timestamptz not null, ends_at timestamptz, paid boolean not null,
 check(ends_at is null or ends_at>=starts_at)
);
create unique index labor_one_break on public.labor_breaks(shift_id) where ends_at is null;
-- Existing data is retained; legacy inconsistent open sessions are reported before migration below.
do $$ begin
 if exists(select employee_id from public.shifts where ends_at is null group by employee_id having count(*)>1) then
  raise exception 'Existen jornadas abiertas simultáneas. Revisarlas sin eliminar registros antes de aplicar la migración 19.';
 end if;
end $$;
drop index public.one_open_shift_per_employee;
create unique index one_open_shift_per_employee on public.shifts(employee_id) where ends_at is null and closed_by_request is null;
alter table public.shifts add constraint labor_closure_request foreign key(closed_by_request) references public.labor_requests(id);
create index labor_shifts_employee_date on public.shifts(employee_id,starts_at);
create index labor_absences_employee_date on public.absences(employee_id,starts_on,ends_on);
create table public.labor_clock_events (
 id uuid primary key default gen_random_uuid(), employee_id uuid not null references public.employees,
 shift_id uuid not null references public.shifts, kind text not null check(kind in ('in','out','break','return')),
 effective_at timestamptz not null, recorded_at timestamptz not null default clock_timestamp(),
 timezone text not null, actor_id uuid not null references public.profiles,
 source text not null default 'web', idempotency_key uuid not null unique
);
create index labor_clock_employee_date on public.labor_clock_events(employee_id,recorded_at desc);
-- Reuse corrections and retain the original shift forever.
alter table public.shift_corrections add column corrected_start timestamptz, add column corrected_end timestamptz,
 add column request_id uuid unique references public.labor_requests, add column break_id uuid references public.labor_breaks;
create index labor_corrections_shift on public.shift_corrections(shift_id,created_at desc);
create index labor_corrections_break on public.shift_corrections(break_id,created_at desc);
create table public.labor_vacation_ledger (
 id uuid primary key default gen_random_uuid(), employee_id uuid not null references public.employees,
 period integer not null check(period between 2000 and 2200), amount numeric(8,3) not null check(amount<>0),
 kind text not null check(kind in ('grant','accrual','reserve','refund','adjustment','carry')),
 request_id uuid references public.labor_requests, reason text not null check(length(trim(reason))>=3),
 actor_id uuid not null references public.profiles, created_at timestamptz not null default now(),
 idempotency_key uuid not null unique, unique(request_id,kind)
);
create index labor_ledger_employee on public.labor_vacation_ledger(employee_id,period);
create table public.labor_notifications (
 id uuid primary key default gen_random_uuid(), recipient uuid not null references public.profiles,
 request_id uuid references public.labor_requests, message text not null, read_at timestamptz,
 created_at timestamptz not null default now()
);
create index labor_notifications_recipient on public.labor_notifications(recipient,created_at desc);
create table public.labor_audit (
 id uuid primary key default gen_random_uuid(), employee_id uuid references public.employees,
 actor_id uuid references public.profiles, actor_role text default private.current_role(), source text not null default 'web', entity text not null, entity_id uuid not null,
 operation text not null, before_data jsonb, after_data jsonb, occurred_at timestamptz not null default clock_timestamp()
);
create index labor_audit_employee_date on public.labor_audit(employee_id,occurred_at desc);
create table public.labor_overtime (
 id uuid primary key default gen_random_uuid(), shift_id uuid not null references public.shifts,
 category text not null check(category in ('extra','complementary','paid','rest')),
 minutes numeric not null check(minutes>0), reason text not null check(length(trim(reason))>=3),
 actor_id uuid not null references public.profiles, created_at timestamptz not null default now(), idempotency_key uuid not null unique
);

create function private.labor_audit() returns trigger language plpgsql security definer set search_path='' as $$
declare doc jsonb; eid uuid;
begin
 doc=coalesce(to_jsonb(new),to_jsonb(old));
 eid=nullif(doc->>'employee_id','')::uuid;
 if tg_table_name='employees' then eid=(doc->>'id')::uuid;end if;
 if eid is null and doc ? 'shift_id' then select employee_id into eid from public.shifts where id=(doc->>'shift_id')::uuid; end if;
 insert into public.labor_audit(employee_id,actor_id,entity,entity_id,operation,before_data,after_data)
 values(eid,auth.uid(),tg_table_name,(doc->>'id')::uuid,tg_op,to_jsonb(old),to_jsonb(new));
 return coalesce(new,old);
end $$;
create function private.labor_immutable() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Registro histórico inmutable. Utiliza una solicitud de corrección.'; end $$;
create function private.labor_access(e uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.is_admin() or (private.current_role() is not null and exists(select 1 from public.employees where id=e and profile_id=auth.uid()));
$$;
grant execute on function private.labor_access(uuid) to authenticated;
-- Direct DML is forbidden, including for admins: all business writes go through guarded RPCs.
revoke insert,update,delete on public.shifts,public.shift_corrections,public.absences from authenticated;
do $$ declare t text; begin
 foreach t in array array['labor_schedules','labor_holidays','labor_requests','labor_breaks','labor_clock_events','labor_vacation_ledger','labor_notifications','labor_audit','labor_overtime'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
 end loop;
 foreach t in array array['labor_schedules','labor_requests','labor_vacation_ledger'] loop
  execute format('create policy labor_read on public.%I for select to authenticated using(private.labor_access(employee_id))',t);
 end loop;
 foreach t in array array['labor_breaks','labor_overtime'] loop
  execute format('create policy labor_read on public.%I for select to authenticated using(exists(select 1 from public.shifts s where s.id=shift_id and private.labor_access(s.employee_id)))',t);
 end loop;
 foreach t in array array['labor_schedule_templates','labor_schedules','labor_holidays','labor_requests','labor_breaks','labor_clock_events','labor_vacation_ledger','labor_overtime','shifts','shift_corrections','absences','employees'] loop
  execute format('create trigger labor_history after insert or update or delete on public.%I for each row execute function private.labor_audit()',t);
 end loop;
 foreach t in array array['labor_schedule_templates','labor_schedules','labor_clock_events','labor_vacation_ledger','labor_audit','labor_overtime','shift_corrections'] loop
  execute format('create trigger labor_immutable before update or delete on public.%I for each row execute function private.labor_immutable()',t);
 end loop;
end $$;
create policy labor_read on public.labor_clock_events for select to authenticated using(private.labor_access(employee_id));
create policy labor_read on public.labor_holidays for select to authenticated using(private.is_admin() or (private.current_role() is not null and (employee_id is null or private.labor_access(employee_id))));
create policy labor_read on public.labor_audit for select to authenticated using(private.is_admin());
create policy labor_read on public.labor_notifications for select to authenticated using(recipient=auth.uid() and private.current_role() is not null);

create function private.labor_schedule(e uuid,d date) returns public.labor_schedules language sql stable set search_path='' as $$
 select s from public.labor_schedules s where employee_id=e and valid_from<=d order by valid_from desc limit 1;
$$;
create function private.labor_holiday(e uuid,d date) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.labor_holidays h join public.employees w on w.id=e where h.day=d and (h.employee_id=e or (h.employee_id is null and (h.workplace is null or h.workplace=w.workplace))));
$$;
create function private.labor_leave_units(e uuid,a date,b date) returns numeric language plpgsql stable set search_path='' as $$
declare d date; s public.labor_schedules; n numeric=0;
begin
 for d in select generate_series(a::timestamp,b::timestamp,interval '1 day')::date loop
  s=private.labor_schedule(e,d);
  if s.id is null then raise exception 'Configura primero el calendario y las vacaciones del empleado.'; end if;
  if s.vacation_basis='calendar' or (not private.labor_holiday(e,d) and jsonb_array_length(coalesce(s.week->extract(isodow from d)::text,'[]'))>0) then n=n+1; end if;
 end loop;
 return n;
end $$;
create function private.labor_notify(r public.labor_requests,msg text) returns void language plpgsql set search_path='' as $$
begin
 insert into public.labor_notifications(recipient,request_id,message)
 select p.id,r.id,msg from public.profiles p where p.active and (p.role in ('director','admin') or p.id=(select profile_id from public.employees where id=r.employee_id));
end $$;

create function public.labor_clock(action text,key uuid,expected uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.employees; s public.shifts; b public.labor_breaks; last_id uuid; prior public.labor_clock_events; cfg public.labor_schedules; at_time timestamptz=clock_timestamp(); result uuid;
begin
 if private.current_role() is null then raise exception 'Sin acceso'; end if;
 select * into e from public.employees where profile_id=auth.uid() and active for update;
 if e.id is null then raise exception 'No hay una ficha activa vinculada a tu cuenta.'; end if;
 if key is null or action not in ('in','out','break','return') then raise exception 'Acción inválida'; end if;
 select * into prior from public.labor_clock_events where idempotency_key=key;
 if prior.id is not null then
  if prior.employee_id<>e.id or prior.kind<>action then raise exception 'Clave de reintento incompatible'; end if;
  return prior.id;
 end if;
 select id into last_id from public.labor_clock_events where employee_id=e.id order by recorded_at desc,id desc limit 1;
 if last_id is distinct from expected then raise exception 'El estado ha cambiado en otro dispositivo. Actualiza antes de fichar.'; end if;
 select * into s from public.shifts where employee_id=e.id and ends_at is null and closed_by_request is null for update;
 cfg=private.labor_schedule(e.id,(at_time at time zone coalesce((private.labor_schedule(e.id,current_date)).timezone,'Europe/Madrid'))::date);
 if e.left_on<(at_time at time zone coalesce(cfg.timezone,'Europe/Madrid'))::date or e.hired_on>(at_time at time zone coalesce(cfg.timezone,'Europe/Madrid'))::date then raise exception 'La fecha queda fuera del contrato activo'; end if;
 if action='in' then
  if s.id is not null then raise exception 'Ya tienes una jornada abierta.'; end if;
  insert into public.shifts(employee_id,starts_at,timezone,schedule_snapshot) values(e.id,at_time,coalesce(cfg.timezone,'Europe/Madrid'),coalesce(to_jsonb(cfg),'{}')) returning * into s;
 else
  if s.id is null then raise exception 'No hay una jornada abierta. Solicita una corrección si olvidaste la entrada.'; end if;
  select * into b from public.labor_breaks where shift_id=s.id and ends_at is null for update;
  if action='break' then
   if b.id is not null then raise exception 'Ya estás en descanso.'; end if;
   insert into public.labor_breaks(shift_id,starts_at,paid) values(s.id,at_time,coalesce((s.schedule_snapshot->>'paid_break')::boolean,false));
  elsif action='return' then
   if b.id is null then raise exception 'No hay descanso abierto.'; end if;
   update public.labor_breaks set ends_at=at_time where id=b.id;
  else
   update public.labor_breaks set ends_at=at_time where id=b.id;
   update public.shifts set ends_at=at_time where id=s.id;
  end if;
 end if;
 insert into public.labor_clock_events(employee_id,shift_id,kind,effective_at,timezone,actor_id,idempotency_key)
 values(e.id,s.id,action,at_time,s.timezone,auth.uid(),key) returning id into result;
 return result;
end $$;

create function public.labor_request(doc jsonb,key uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.employees; r public.labor_requests; a public.absences; k text=doc->>'kind'; start_day date; end_day date; n numeric; cfg public.labor_schedules; target public.labor_requests;
begin
 if private.current_role() is null then raise exception 'Sin acceso'; end if;
 select * into e from public.employees where id=case when private.is_admin() and nullif(doc->>'employee_id','') is not null then (doc->>'employee_id')::uuid else (select id from public.employees where profile_id=auth.uid()) end for update;
 if e.id is null or not e.active then raise exception 'Empleado no disponible'; end if;
 select * into r from public.labor_requests where idempotency_key=key;
 if r.id is not null then
  if r.employee_id<>e.id or r.payload<>doc then raise exception 'Clave de reintento incompatible'; end if; return r.id;
 end if;
 if key is null or k is null or k not in ('holiday','sick','personal','other','correction','cancellation') or length(coalesce(doc->>'reason',''))>2000 then raise exception 'Solicitud inválida'; end if;
 if k='cancellation' then
  select * into target from public.labor_requests where id=(doc->>'target_id')::uuid and employee_id=e.id;
  if target.id is null or target.status not in ('approved','communicated') or target.absence_id is null then raise exception 'Solo se pueden cancelar autorizaciones de ausencia vigentes'; end if;
  if exists(select 1 from public.labor_requests where target_id=target.id and status in ('pending','review','documentation')) then raise exception 'Ya hay una cancelación pendiente'; end if;
 elsif k='correction' then
  if length(trim(coalesce(doc->>'reason','')))<3 then raise exception 'Indica el motivo de la corrección'; end if;
  if nullif(doc->>'shift_id','') is not null and not exists(select 1 from public.shifts where id=(doc->>'shift_id')::uuid and employee_id=e.id) then raise exception 'Registro no accesible'; end if;
  if (doc->>'start')::timestamptz is null or (doc->>'end')::timestamptz is null or (doc->>'end')::timestamptz <= (doc->>'start')::timestamptz or (doc->>'end')::timestamptz>clock_timestamp() then raise exception 'Revisa las horas declaradas (deben ser pasadas e incluir zona horaria).'; end if;
 else
  start_day=(doc->>'start')::date; end_day=(doc->>'end')::date;
  if start_day is null or end_day is null or end_day<start_day or end_day-start_day>366 then raise exception 'Intervalo inválido (máximo 367 días)'; end if;
  if k='holiday' and extract(year from start_day)<>extract(year from end_day) then raise exception 'Solicita cada año por separado para conservar el saldo de cada periodo.'; end if;
  if e.hired_on>start_day or e.left_on<end_day then raise exception 'El periodo queda fuera del contrato'; end if;
  if nullif(doc->>'replace_id','') is not null then
   select * into target from public.labor_requests where id=(doc->>'replace_id')::uuid and employee_id=e.id and status in ('approved','communicated') and absence_id is not null;
   if target.id is null or k='sick' then raise exception 'Modificación no válida'; end if;
   if exists(select 1 from public.labor_requests where target_id=target.id and status in ('pending','review','documentation')) then raise exception 'Ya existe una modificación o cancelación pendiente'; end if;
  end if;
  if exists(select 1 from public.absences where employee_id=e.id and id is distinct from target.absence_id and status in ('pending','approved') and not(k='sick' and kind='holiday') and starts_on<=end_day and ends_on>=start_day
   and (starts_at is null or nullif(doc->>'partial_start','') is null or (starts_at<(doc->>'partial_end')::timestamptz and ends_at>(doc->>'partial_start')::timestamptz))) then raise exception 'Ya existe una ausencia o solicitud en ese intervalo. Revisa los solapamientos.'; end if;
  cfg=private.labor_schedule(e.id,start_day);
  n=case when k='holiday' then private.labor_leave_units(e.id,start_day,end_day) else 0 end;
  if k='holiday' and nullif(doc->>'partial_start','') is not null then raise exception 'Las vacaciones se solicitan por días completos'; end if;
  if nullif(doc->>'partial_start','') is not null and ((doc->>'partial_end')::timestamptz is null or (doc->>'partial_end')::timestamptz<=(doc->>'partial_start')::timestamptz or ((doc->>'partial_start')::timestamptz at time zone coalesce(cfg.timezone,'Europe/Madrid'))::date<start_day or ((doc->>'partial_end')::timestamptz at time zone coalesce(cfg.timezone,'Europe/Madrid'))::date>end_day) then raise exception 'Horas parciales fuera del periodo'; end if;
  insert into public.absences(employee_id,starts_on,ends_on,kind,reason,status,starts_at,ends_at,units,paid,rules_snapshot)
  values(e.id,start_day,end_day,k,nullif(doc->>'reason',''),case when k='sick' then 'approved' else 'pending' end,nullif(doc->>'partial_start','')::timestamptz,nullif(doc->>'partial_end','')::timestamptz,n,k in ('holiday','sick','personal'),coalesce(to_jsonb(cfg),'{}')) returning * into a;
 end if;
 insert into public.labor_requests(employee_id,kind,absence_id,shift_id,target_id,payload,reason,status,actor_id,idempotency_key)
 values(e.id,k,a.id,nullif(doc->>'shift_id','')::uuid,target.id,doc,coalesce(doc->>'reason',''),case when k='sick' then 'communicated' else 'pending' end,auth.uid(),key) returning * into r;
 perform private.labor_notify(r,case when k='sick' then 'Comunicación de ausencia registrada' else 'Nueva solicitud laboral' end);
 return r.id;
end $$;

create function public.labor_resolve(request_id uuid,decision text,note text default '') returns void language plpgsql security definer set search_path='' as $$
declare r public.labor_requests; a public.absences; target public.labor_requests; e uuid; bal numeric; s public.shifts; b public.labor_breaks; ns timestamptz; ne timestamptz;
begin
 select employee_id into e from public.labor_requests where id=request_id;
 if e is null or not private.labor_access(e) then raise exception 'Sin acceso'; end if;
 perform 1 from public.employees where id=e for update;
 select * into r from public.labor_requests where id=request_id for update;
 if decision not in ('review','documentation','approved','rejected','cancelled') or decision is null or length(note)>2000 then raise exception 'Resolución inválida'; end if;
 if not private.is_admin() and not(decision='cancelled' and r.status in ('pending','review','documentation')) then raise exception 'Sin permiso para resolver'; end if;
 if r.status=decision then return; end if;
 if r.status not in ('pending','review','documentation') then raise exception 'La solicitud ya está resuelta'; end if;
 if decision in ('rejected','approved','documentation') and length(trim(note))<3 then raise exception 'Indica una justificación'; end if;
 if decision='approved' then
  if r.kind='cancellation' then
   select * into target from public.labor_requests where id=r.target_id for update;
   if target.status not in ('approved','communicated') then raise exception 'La autorización original ya no está vigente'; end if;
   update public.absences set status='cancelled' where id=target.absence_id;
   update public.labor_requests set status='cancelled',resolution=note,reviewed_by=auth.uid(),reviewed_at=now() where id=target.id;
   insert into public.labor_vacation_ledger(employee_id,period,amount,kind,request_id,reason,actor_id,idempotency_key)
   select e,period,-amount,'refund',target.id,note,auth.uid(),gen_random_uuid() from public.labor_vacation_ledger v where v.request_id=target.id and v.kind='reserve';
  elsif r.kind='correction' then
   ns=(r.payload->>'start')::timestamptz; ne=(r.payload->>'end')::timestamptz;
   if ne>clock_timestamp() then raise exception 'No se pueden aprobar horas futuras'; end if;
   if r.shift_id is not null then select * into s from public.shifts where id=r.shift_id for update; end if;
   if exists(select 1 from public.shifts x left join lateral(select corrected_start,corrected_end from public.shift_corrections c where c.shift_id=x.id and c.break_id is null and c.request_id is not null order by c.created_at desc,c.id desc limit 1)c on true where x.employee_id=e and x.id is distinct from r.shift_id and coalesce(c.corrected_start,x.starts_at)<ne and coalesce(c.corrected_end,x.ends_at,'infinity')>ns) then raise exception 'La corrección solapa otra jornada'; end if;
   if nullif(r.payload->>'break_id','') is not null then
    select * into b from public.labor_breaks where id=(r.payload->>'break_id')::uuid and shift_id=s.id;
    if b.id is null or ns<s.starts_at or ne>coalesce(s.ends_at,clock_timestamp()) then raise exception 'Descanso fuera de jornada'; end if;
    if exists(select 1 from public.labor_breaks x where x.shift_id=s.id and x.id<>b.id and x.starts_at<ne and coalesce(x.ends_at,'infinity')>ns) then raise exception 'Descansos solapados'; end if;
    insert into public.shift_corrections(shift_id,break_id,reason,previous_start,previous_end,corrected_start,corrected_end,corrected_by,request_id) values(s.id,b.id,r.reason,b.starts_at,b.ends_at,ns,ne,auth.uid(),r.id);
   elsif s.id is not null then
    if exists(select 1 from public.labor_breaks where shift_id=s.id and (starts_at<ns or coalesce(ends_at,ne)>ne)) then raise exception 'La corrección deja descansos fuera de la jornada'; end if;
    insert into public.shift_corrections(shift_id,reason,previous_start,previous_end,corrected_start,corrected_end,corrected_by,request_id) values(s.id,r.reason,s.starts_at,s.ends_at,ns,ne,auth.uid(),r.id);
    if s.ends_at is null then update public.shifts set closed_by_request=r.id where id=s.id; end if;
    -- Operational closure references the approved declared exit; the original end remains null.
   else
    insert into public.shifts(employee_id,starts_at,ends_at,source,timezone,schedule_snapshot) values(e,ns,ne,'correction:'||r.id,coalesce((private.labor_schedule(e,(ns at time zone 'Europe/Madrid')::date)).timezone,'Europe/Madrid'),coalesce(to_jsonb(private.labor_schedule(e,(ns at time zone 'Europe/Madrid')::date)),'{}')) returning * into s;
    update public.labor_requests set shift_id=s.id where id=r.id;
   end if;
  else
   if r.target_id is not null then
    select * into target from public.labor_requests where id=r.target_id for update;
    if target.status not in ('approved','communicated') then raise exception 'La autorización original ha cambiado'; end if;
    update public.absences set status='cancelled' where id=target.absence_id;
    update public.labor_requests set status='cancelled',resolution=note,reviewed_by=auth.uid(),reviewed_at=now() where id=target.id;
    insert into public.labor_vacation_ledger(employee_id,period,amount,kind,request_id,reason,actor_id,idempotency_key)
    select e,v.period,-v.amount,'refund',target.id,note,auth.uid(),gen_random_uuid() from public.labor_vacation_ledger v where v.request_id=target.id and v.kind='reserve';
   end if;
   select * into a from public.absences where id=r.absence_id for update;
   if a.kind='holiday' then
    select coalesce(sum(amount),0) into bal from public.labor_vacation_ledger where employee_id=e and period=extract(year from a.starts_on)::integer;
    if a.units<=0 or bal<a.units then raise exception 'Saldo insuficiente. Registra el devengo o un ajuste justificado.'; end if;
    insert into public.labor_vacation_ledger(employee_id,period,amount,kind,request_id,reason,actor_id,idempotency_key) values(e,extract(year from a.starts_on)::integer,-a.units,'reserve',r.id,note,auth.uid(),gen_random_uuid());
   end if;
   update public.absences set status='approved',reviewed_by=auth.uid(),reviewed_at=now() where id=a.id;
  end if;
 elsif decision in ('rejected','cancelled') then
  update public.absences set status=case when decision='rejected' then 'rejected' else 'cancelled' end,reviewed_by=auth.uid(),reviewed_at=now() where id=r.absence_id;
 end if;
 update public.labor_requests set status=decision,resolution=note,reviewed_by=auth.uid(),reviewed_at=now() where id=r.id;
 perform private.labor_notify(r,'Solicitud: '||case decision when 'approved' then 'aprobada' when 'rejected' then 'rechazada' when 'review' then 'en revisión' when 'documentation' then 'documentación requerida' when 'cancelled' then 'cancelada' end);
end $$;

create table public.labor_config_commands(
 id uuid primary key,actor_id uuid not null references public.profiles,action text not null,payload jsonb not null,created_at timestamptz not null default now()
);
alter table public.labor_config_commands enable row level security;
revoke all on public.labor_config_commands from public,anon,authenticated;
create trigger labor_immutable before update or delete on public.labor_config_commands for each row execute function private.labor_immutable();

create function public.labor_config(action text,doc jsonb,key uuid) returns void language plpgsql security definer set search_path='' as $$
declare e uuid=nullif(doc->>'employee_id','')::uuid; day_row record; slot jsonb; last_end integer; m integer; n integer; s public.shifts; cfg public.labor_schedules; total numeric; prior public.labor_vacation_ledger; d date; employee public.employees; period_start date; period_end date; cutoff date;
begin
 if not private.is_admin() then raise exception 'Sin permiso'; end if;
 if key is null then raise exception 'Falta clave de operación'; end if;
 perform pg_advisory_xact_lock(hashtextextended(key::text,0));
 if exists(select 1 from public.labor_config_commands where id=key) then
  if not exists(select 1 from public.labor_config_commands c where c.id=key and c.actor_id=auth.uid() and c.action=labor_config.action and c.payload=doc) then raise exception 'Reintento incompatible'; end if;
  return;
 end if;
 insert into public.labor_config_commands(id,actor_id,action,payload) values(key,auth.uid(),action,doc);
 perform 1 from public.employees where id=e for update;
 if action in ('schedule','template') then
  if length(trim(coalesce(doc->>'reason','')))<3 or jsonb_typeof(doc->'week')<>'object' or (action='schedule' and doc->>'valid_from' is null) then raise exception 'Revisa horario, vigencia y motivo'; end if;
  for day_row in select * from jsonb_each(doc->'week') loop
   if day_row.key not in ('1','2','3','4','5','6','7') or jsonb_typeof(day_row.value)<>'array' then raise exception 'Día inválido'; end if;
   last_end=-1;
   for slot in select * from jsonb_array_elements(day_row.value) loop
    if jsonb_typeof(slot)<>'array' or jsonb_array_length(slot)<>2 then raise exception 'Tramo inválido'; end if;
    m=(slot->>0)::integer; n=(slot->>1)::integer;
    if m<0 or m>=1440 or n<=m or n>2880 or m<last_end then raise exception 'Tramos solapados o inválidos'; end if;
    last_end=n;
   end loop;
  end loop;
  if action='template' then
   insert into public.labor_schedule_templates(name,week,created_by) values(doc->>'name',doc->'week',auth.uid());return;
  end if;
  if exists(select 1 from public.shifts where employee_id=e and (starts_at at time zone timezone)::date >= (doc->>'valid_from')::date) then raise exception 'No se puede cambiar retroactivamente un horario con fichajes. Usa una vigencia futura.'; end if;
  insert into public.labor_schedules(employee_id,valid_from,timezone,week,contract_kind,annual_hours,vacation_days,vacation_basis,agreement,paid_break,reason,created_by)
  values(e,(doc->>'valid_from')::date,doc->>'timezone',doc->'week',doc->>'contract_kind',nullif(doc->>'annual_hours','')::numeric,(doc->>'vacation_days')::numeric,doc->>'vacation_basis',nullif(doc->>'agreement',''),coalesce((doc->>'paid_break')::boolean,false),doc->>'reason',auth.uid());
 elsif action='holiday' then
  if length(trim(coalesce(doc->>'name','')))<2 then raise exception 'Indica el nombre'; end if;
  insert into public.labor_holidays(day,name,employee_id,workplace,created_by) values((doc->>'day')::date,doc->>'name',e,nullif(doc->>'workplace',''),auth.uid());
 elsif action='accrual' then
  if key is null or length(trim(coalesce(doc->>'reason','')))<3 then raise exception 'Indica motivo y clave'; end if;
  if exists(select 1 from public.labor_vacation_ledger where idempotency_key=key and employee_id=e and kind='accrual') then return; end if;
  select * into employee from public.employees where id=e;
  if employee.hired_on is null then raise exception 'Configura la fecha de incorporación para calcular el devengo'; end if;
  period_start=make_date((doc->>'period')::integer,1,1); period_end=make_date((doc->>'period')::integer,12,31);
  cutoff=least(period_end,current_date,coalesce(employee.left_on,period_end)); total=0;
  for d in select generate_series(greatest(period_start,employee.hired_on)::timestamp,cutoff::timestamp,interval '1 day')::date loop
   cfg=private.labor_schedule(e,d);
   if cfg.id is null then raise exception 'Falta un horario vigente en parte del periodo'; end if;
   total=total+cfg.vacation_days/(period_end-period_start+1);
  end loop;
  total=round(total,3)-(select coalesce(sum(amount),0) from public.labor_vacation_ledger where employee_id=e and period=extract(year from period_start)::integer and kind='accrual');
  if total<>0 then insert into public.labor_vacation_ledger(employee_id,period,amount,kind,reason,actor_id,idempotency_key) values(e,extract(year from period_start)::integer,total,'accrual',doc->>'reason',auth.uid(),key); end if;
 elsif action='balance' then
  if key is null then raise exception 'Falta clave'; end if;
  select * into prior from public.labor_vacation_ledger where idempotency_key=key;
  if prior.id is not null then
   if prior.employee_id is distinct from e or prior.amount<>(doc->>'amount')::numeric or prior.reason<>doc->>'reason' then raise exception 'Reintento incompatible'; end if; return;
  end if;
  insert into public.labor_vacation_ledger(employee_id,period,amount,kind,reason,actor_id,idempotency_key) values(e,(doc->>'period')::integer,(doc->>'amount')::numeric,'adjustment',doc->>'reason',auth.uid(),key);
 elsif action='employee' then
  if length(trim(coalesce(doc->>'name','')))<2 or length(doc->>'name')>120 or length(trim(coalesce(doc->>'reason','')))<3 then raise exception 'Indica nombre y motivo'; end if;
  update public.employees set name=doc->>'name',title=doc->>'title',department=doc->>'department',team=doc->>'team',workplace=doc->>'workplace',hired_on=nullif(doc->>'hired_on','')::date,left_on=nullif(doc->>'left_on','')::date,active=coalesce((doc->>'active')::boolean,true) where id=e;
  insert into public.labor_audit(employee_id,actor_id,entity,entity_id,operation,after_data) values(e,auth.uid(),'employee_configuration',e,'UPDATE',doc);
 elsif action='overtime' then
  select * into s from public.shifts where id=(doc->>'shift_id')::uuid for update;
  if s.id is null or s.ends_at is null then raise exception 'Selecciona un tramo finalizado'; end if;
  cfg=private.labor_schedule(s.employee_id,(s.starts_at at time zone s.timezone)::date);
  if cfg.contract_kind='part' and doc->>'category'='extra' then raise exception 'Contrato parcial: revisa el pacto de horas complementarias y las excepciones legales'; end if;
  select coalesce(sum(minutes) filter(where category in ('extra','complementary')),0) into total from public.labor_overtime where shift_id=s.id;
  if doc->>'category' in ('extra','complementary') and total+(doc->>'minutes')::numeric>extract(epoch from (s.ends_at-s.starts_at))/60 then raise exception 'La clasificación supera el tiempo registrado'; end if;
  if doc->>'category' in ('paid','rest') and (doc->>'minutes')::numeric>(select coalesce(sum(case when category in ('extra','complementary') then minutes else -minutes end),0) from public.labor_overtime where shift_id=s.id) then raise exception 'Compensación superior al saldo reconocido'; end if;
  insert into public.labor_overtime(shift_id,category,minutes,reason,actor_id,idempotency_key) values(s.id,doc->>'category',(doc->>'minutes')::numeric,doc->>'reason',auth.uid(),key) on conflict(idempotency_key) do nothing;
 else raise exception 'Configuración desconocida'; end if;
end $$;

-- Day totals use absolute instants and intersect each interval, correctly splitting at local midnight.
create function private.labor_day(e uuid,d date,at_time timestamptz) returns jsonb language plpgsql stable set search_path='' as $$
declare cfg public.labor_schedules; z text; lo timestamptz; hi timestamptz; planned numeric=0; justified numeric=0; justified_paid numeric=0; actual numeric=0; pause numeric=0; paid_pause numeric=0; night numeric=0; ordinary numeric; ext numeric=0; comp numeric=0; slot jsonb; x record; a record; p timestamptz; q timestamptz; st timestamptz; en timestamptz; deducted numeric; minutes numeric; night_part numeric; total_deducted numeric; shift_minutes numeric; recognized numeric; continuous_start timestamptz; longest_work interval; nlo timestamptz; nhi timestamptz; flags text[]='{}'; prev_day date;
begin
 cfg=private.labor_schedule(e,d); z=coalesce(cfg.timezone,'Europe/Madrid');
 lo=d::timestamp at time zone z; hi=(d+1)::timestamp at time zone z;
 -- Include the prior day's overnight planned intervals.
 for prev_day in select d-1 union all select d loop
  for slot in select * from jsonb_array_elements(coalesce((private.labor_schedule(e,prev_day)).week->extract(isodow from prev_day)::text,'[]')) loop
   st=(prev_day::timestamp+make_interval(mins=>(slot->>0)::integer)) at time zone z;
   en=(prev_day::timestamp+make_interval(mins=>(slot->>1)::integer)) at time zone z;
   st=greatest(st,lo); en=least(en,hi);
   if en<=st or private.labor_holiday(e,d) then continue; end if;
   minutes=extract(epoch from en-st)/60; planned=planned+minutes;
   select coalesce(sum(extract(epoch from upper(v)-lower(v))/60),0) into minutes from (
    select unnest(range_agg(tstzrange(greatest(st,coalesce(abs.starts_at,lo)),least(en,coalesce(abs.ends_at,hi)),'[)'))) v
    from public.absences abs where abs.employee_id=e and abs.status='approved' and abs.starts_on<=d and abs.ends_on>=d and greatest(st,coalesce(abs.starts_at,lo))<least(en,coalesce(abs.ends_at,hi))
   ) covered;
   justified=justified+minutes;
   select coalesce(sum(extract(epoch from upper(v)-lower(v))/60),0) into minutes from (
    select unnest(range_agg(tstzrange(greatest(st,coalesce(abs.starts_at,lo)),least(en,coalesce(abs.ends_at,hi)),'[)'))) v
    from public.absences abs where abs.employee_id=e and abs.status='approved' and abs.paid and abs.starts_on<=d and abs.ends_on>=d and greatest(st,coalesce(abs.starts_at,lo))<least(en,coalesce(abs.ends_at,hi))
   ) paid_covered;
   justified_paid=justified_paid+minutes;
  end loop;
 end loop;
 justified=least(planned,justified);
 for x in select s.*,coalesce(c.corrected_start,s.starts_at) es,coalesce(c.corrected_end,s.ends_at,at_time) ee
 from public.shifts s left join lateral(select corrected_start,corrected_end from public.shift_corrections c where c.shift_id=s.id and c.break_id is null and c.request_id is not null order by c.created_at desc,c.id desc limit 1)c on true
 where s.employee_id=e and coalesce(c.corrected_start,s.starts_at)<hi and coalesce(c.corrected_end,s.ends_at,at_time)>lo loop
  p=greatest(x.es,lo); q=least(x.ee,hi,at_time); if q<=p then continue; end if;
  deducted=0; total_deducted=0; continuous_start=x.es; longest_work=interval '0';
  night_part=greatest(0,extract(epoch from least(q,(d::timestamp+interval '6 hours') at time zone z)-greatest(p,lo))/60)+greatest(0,extract(epoch from least(q,hi)-greatest(p,(d::timestamp+interval '22 hours') at time zone z))/60);
  for a in select b.*,coalesce(c.corrected_start,b.starts_at) bs,coalesce(c.corrected_end,b.ends_at,at_time) be from public.labor_breaks b left join lateral(select corrected_start,corrected_end from public.shift_corrections c where c.break_id=b.id and c.request_id is not null order by c.created_at desc,c.id desc limit 1)c on true where b.shift_id=x.id order by bs loop
   if a.be-a.bs>=interval '15 minutes' then longest_work=greatest(longest_work,a.bs-continuous_start);continuous_start=greatest(continuous_start,a.be);end if;
   minutes=greatest(0,extract(epoch from least(q,a.be)-greatest(p,a.bs))/60);
   pause=pause+minutes;
   if a.paid then paid_pause=paid_pause+minutes; else deducted=deducted+minutes; total_deducted=total_deducted+greatest(0,extract(epoch from least(x.ee,a.be)-greatest(x.es,a.bs))/60);
    night_part=night_part-greatest(0,extract(epoch from least(q,a.be,(d::timestamp+interval '6 hours') at time zone z)-greatest(p,a.bs,lo))/60)-greatest(0,extract(epoch from least(q,a.be,hi)-greatest(p,a.bs,(d::timestamp+interval '22 hours') at time zone z))/60);
   end if;
  end loop;
  minutes=greatest(0,extract(epoch from q-p)/60-deducted);
  actual=actual+minutes; night=night+greatest(0,night_part);
  longest_work=greatest(longest_work,x.ee-continuous_start);
  if longest_work>interval '6 hours' then flags=array_append(flags,'Revisar descanso en jornada continuada');end if;
  shift_minutes=greatest(0,extract(epoch from x.ee-x.es)/60-total_deducted);
  if shift_minutes>0 then
   select coalesce(sum(o.minutes) filter(where category='extra'),0) into recognized from public.labor_overtime o where shift_id=x.id;
   ext=ext+recognized*minutes/shift_minutes;
   select coalesce(sum(o.minutes) filter(where category='complementary'),0) into recognized from public.labor_overtime o where shift_id=x.id;
   comp=comp+recognized*minutes/shift_minutes;
  end if;
  if x.ends_at is null and x.closed_by_request is null and at_time-x.starts_at>interval '16 hours' then flags=array_append(flags,'Jornada abierta prolongada'); end if;
  if exists(select 1 from public.absences where employee_id=e and status='approved' and starts_on<=d and ends_on>=d and coalesce(starts_at,lo)<q and coalesce(ends_at,hi)>p) then flags=array_append(flags,'Trabajo durante indisponibilidad'); end if;
 end loop;

 if cfg.id is null then flags=array_append(flags,'Horario pendiente de configurar'); end if;
 if actual>planned-justified+15 then flags=array_append(flags,'Exceso pendiente de revisión'); end if;

 if d<(at_time at time zone z)::date and actual=0 and planned>justified then flags=array_append(flags,'Sin registro: revisar circunstancias'); end if;
 if exists(select 1 from public.shifts s where s.employee_id=e and (s.starts_at at time zone s.timezone)::date=d and s.starts_at-(select max(t.ends_at) from public.shifts t where t.employee_id=e and t.ends_at<=s.starts_at)<interval '12 hours') then flags=array_append(flags,'Revisar descanso entre jornadas'); end if;
 return jsonb_build_object('employee_id',e,'day',d,'timezone',z,'planned',planned,'justified',justified,'justified_paid',least(justified,justified_paid),'justified_unpaid',greatest(0,justified-justified_paid),'expected',greatest(0,planned-justified),'worked',actual,'breaks',pause,'paid_breaks',paid_pause,'difference',actual-greatest(0,planned-justified),'extra',ext,'complementary',comp,'ordinary',greatest(0,actual-ext-comp),'night',night,'holiday_worked',case when private.labor_holiday(e,d) then actual else 0 end,'holiday',private.labor_holiday(e,d),'issues',to_jsonb(flags));
end $$;

create function public.labor_agenda(from_day date,to_day date) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if private.current_role() is null then raise exception 'Sin acceso'; end if;
 if to_day<from_day or to_day-from_day>366 then raise exception 'Intervalo inválido'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id','labor-'||a.id,'requestId',r.id,'employeeId',e.id,'title',case when a.kind='holiday' then 'Vacaciones' when a.kind='personal' then 'Permiso' else 'No disponible' end||' · '||e.name,'start',coalesce(a.starts_at,a.starts_on::timestamp at time zone coalesce(a.rules_snapshot->>'timezone','Europe/Madrid')),'end',coalesce(a.ends_at,(a.ends_on+1)::timestamp at time zone coalesce(a.rules_snapshot->>'timezone','Europe/Madrid'))-interval '1 millisecond','kind',case when a.kind='holiday' then 'Vacaciones' when a.kind='personal' then 'Permiso' else 'Ausencia' end,'labor',true,'jobId','','resource',''))
 from public.absences a join public.employees e on e.id=a.employee_id left join public.labor_requests r on r.absence_id=a.id
 where a.status='approved' and a.starts_on<=to_day and a.ends_on>=from_day and private.labor_access(e.id)),'[]');
end $$;

create function public.labor_load(from_day date,to_day date,employee_filter uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; at_time timestamptz=statement_timestamp(); today date; ids uuid[];
begin
 if private.current_role() is null then raise exception 'Sin acceso'; end if;
 if from_day is null or to_day is null or to_day<from_day or to_day-from_day>366 then raise exception 'Selecciona un periodo de hasta 367 días'; end if;
 select array_agg(id) into ids from public.employees where private.labor_access(id) and (employee_filter is null or id=employee_filter);
 return jsonb_build_object('server_now',at_time,'admin',private.is_admin(),
 'self_id',(select id from public.employees where profile_id=auth.uid()),
 'employees',coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object('live',private.labor_day(e.id,(at_time at time zone coalesce((private.labor_schedule(e.id,current_date)).timezone,'Europe/Madrid'))::date,at_time),'last_event',(select id from public.labor_clock_events where employee_id=e.id order by recorded_at desc,id desc limit 1),'open_shift',(select to_jsonb(s)||jsonb_build_object('break_open',exists(select 1 from public.labor_breaks where shift_id=s.id and ends_at is null)) from public.shifts s where s.employee_id=e.id and ends_at is null and closed_by_request is null))) from public.employees e where e.id=any(ids)),'[]'),
 'days',coalesce((select jsonb_agg(private.labor_day(e,d::date,at_time)) from unnest(ids) e cross join generate_series(from_day::timestamp,to_day::timestamp,interval '1 day') d),'[]'),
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

-- Backfill existing leave approvals into the single authorisation inbox. No new balances are inferred.
insert into public.labor_requests(employee_id,kind,absence_id,reason,status,actor_id,idempotency_key)
select a.employee_id,a.kind,a.id,coalesce(a.reason,''),a.status,coalesce(a.reviewed_by,e.profile_id,(select id from public.profiles where role in ('director','admin') order by created_at limit 1)),gen_random_uuid()
from public.absences a join public.employees e on e.id=a.employee_id
where coalesce(a.reviewed_by,e.profile_id,(select id from public.profiles where role in ('director','admin') order by created_at limit 1)) is not null;

-- Prevent incompatible new work assignments even via existing direct admin writes.
create function private.labor_assignment_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare j public.jobs;
begin
 perform 1 from public.employees where id=new.employee_id for update;
 select * into j from public.jobs where id=new.job_id;
 if exists(select 1 from public.absences a where employee_id=new.employee_id and status='approved' and starts_on<=j.ends_on and ends_on>=j.starts_on) then raise exception 'Empleado no disponible durante el periodo de la obra. Revisa la planificación.'; end if;
 return new;
end $$;
create trigger labor_availability before insert or update on public.job_members for each row execute function private.labor_assignment_guard();
-- Internal helpers never callable through PostgREST.
revoke all on function private.labor_schedule(uuid,date),private.labor_holiday(uuid,date),private.labor_leave_units(uuid,date,date),private.labor_day(uuid,date,timestamptz),private.labor_notify(public.labor_requests,text),private.labor_audit(),private.labor_immutable(),private.labor_assignment_guard() from public,anon,authenticated;
revoke all on function public.labor_clock(text,uuid,uuid),public.labor_request(jsonb,uuid),public.labor_resolve(uuid,text,text),public.labor_config(text,jsonb,uuid),public.labor_load(date,date,uuid),public.labor_agenda(date,date) from public,anon;
grant execute on function public.labor_clock(text,uuid,uuid),public.labor_request(jsonb,uuid),public.labor_resolve(uuid,text,text),public.labor_config(text,jsonb,uuid),public.labor_load(date,date,uuid),public.labor_agenda(date,date) to authenticated;
commit;
