alter table public.shifts add column missing_out boolean not null default false;
alter table public.labor_breaks add column closed_at_cutoff boolean not null default false;

-- The cutoff is 23:59 on the shift's local start date, including on DST changes.
create function private.labor_cutoff(started_at timestamptz, zone text)
returns timestamptz language sql immutable strict set search_path='' as $$
 select ((started_at at time zone zone)::date + time '23:59') at time zone zone;
$$;

create function private.labor_close_expired(at_time timestamptz, employee_ids uuid[] default null)
returns void language plpgsql set search_path='' as $$
declare closed record;
begin
 for closed in
  update public.shifts s
  set ends_at=greatest(s.starts_at,private.labor_cutoff(s.starts_at,s.timezone)), missing_out=true
  where s.ends_at is null and s.closed_by_request is null
    and (employee_ids is null or s.employee_id=any(employee_ids))
    and at_time>=private.labor_cutoff(s.starts_at,s.timezone)
  returning s.id,s.ends_at
 loop
  -- Historical breaks may already have started after the cutoff.
  update public.labor_breaks b set ends_at=greatest(b.starts_at,closed.ends_at), closed_at_cutoff=true
  where b.shift_id=closed.id and b.ends_at is null;
 end loop;
end $$;

revoke all on function private.labor_close_expired(timestamptz,uuid[]) from public,anon,authenticated;

-- Close overdue rows on migration and independently of browser activity thereafter.
create extension if not exists pg_cron;
select private.labor_close_expired(clock_timestamp());
select cron.schedule('labor-close-expired-shifts', '* * * * *',
  'select private.labor_close_expired(clock_timestamp())');

create or replace function public.labor_clock(action text,key uuid,expected uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.employees; s public.shifts; b public.labor_breaks; last_id uuid; prior public.labor_clock_events; cfg public.labor_schedules; at_time timestamptz; result uuid; z text;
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
 at_time=clock_timestamp();
 perform private.labor_close_expired(at_time,array[e.id]);
 select * into s from public.shifts where employee_id=e.id and ends_at is null and closed_by_request is null for update;
 cfg=private.labor_schedule(e.id,(at_time at time zone coalesce((private.labor_schedule(e.id,current_date)).timezone,'Europe/Madrid'))::date);
 z=coalesce(cfg.timezone,'Europe/Madrid');
 if e.left_on<(at_time at time zone coalesce(cfg.timezone,'Europe/Madrid'))::date or e.hired_on>(at_time at time zone coalesce(cfg.timezone,'Europe/Madrid'))::date then raise exception 'La fecha queda fuera del contrato activo'; end if;
 if action='in' then
  if s.id is not null then raise exception 'Ya tienes una jornada abierta.'; end if;
  if at_time>=private.labor_cutoff(at_time,z) then
   raise exception 'La jornada se cierra a las 23:59. Podrás fichar la entrada a partir de las 00:00.';
  end if;
  if exists(select 1 from public.shifts closed
    where closed.employee_id=e.id
      and (closed.ends_at is not null or closed.closed_by_request is not null)
      and (closed.starts_at at time zone closed.timezone)::date=(at_time at time zone closed.timezone)::date) then
   raise exception 'La jornada de hoy ya está cerrada. Usa Editar para solicitar una corrección.';
  end if;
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

create or replace function private.labor_day(e uuid,d date,at_time timestamptz) returns jsonb language plpgsql stable set search_path='' as $$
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
 for x in select s.*,coalesce(c.corrected_start,s.starts_at) es,coalesce(c.corrected_end,s.ends_at,least(at_time,private.labor_cutoff(s.starts_at,s.timezone))) ee
 from public.shifts s left join lateral(select corrected_start,corrected_end from public.shift_corrections c where c.shift_id=s.id and c.break_id is null and c.request_id is not null order by c.created_at desc,c.id desc limit 1)c on true
 where s.employee_id=e and coalesce(c.corrected_start,s.starts_at)<hi and coalesce(c.corrected_end,s.ends_at,least(at_time,private.labor_cutoff(s.starts_at,s.timezone)))>lo loop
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

 if exists(select 1 from public.shifts s where s.employee_id=e
   and (s.starts_at at time zone s.timezone)::date=d
   and (s.missing_out or (s.ends_at is null and s.closed_by_request is null
        and at_time>=private.labor_cutoff(s.starts_at,s.timezone)))) then
  flags=array_append(flags,'No ha fichado salida');
 end if;
 if cfg.id is null then flags=array_append(flags,'Horario pendiente de configurar'); end if;
 if actual>planned-justified+15 then flags=array_append(flags,'Exceso pendiente de revisión'); end if;

 if d<(at_time at time zone z)::date and actual=0 and planned>justified then flags=array_append(flags,'Sin registro: revisar circunstancias'); end if;
 if exists(select 1 from public.shifts s where s.employee_id=e and (s.starts_at at time zone s.timezone)::date=d and s.starts_at-(select max(t.ends_at) from public.shifts t where t.employee_id=e and t.ends_at<=s.starts_at)<interval '12 hours') then flags=array_append(flags,'Revisar descanso entre jornadas'); end if;
 return jsonb_build_object('employee_id',e,'day',d,'timezone',z,'cutoff',(d + time '23:59') at time zone z,'planned',planned,'justified',justified,'justified_paid',least(justified,justified_paid),'justified_unpaid',greatest(0,justified-justified_paid),'expected',greatest(0,planned-justified),'worked',actual,'breaks',pause,'paid_breaks',paid_pause,'difference',actual-greatest(0,planned-justified),'extra',ext,'complementary',comp,'ordinary',greatest(0,actual-ext-comp),'night',night,'holiday_worked',case when private.labor_holiday(e,d) then actual else 0 end,'holiday',private.labor_holiday(e,d),'issues',to_jsonb(flags));
end $$;

create or replace function public.labor_load(from_day date,to_day date,employee_filter uuid default null) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare result jsonb; at_time timestamptz=statement_timestamp(); today date; ids uuid[];
begin
 if private.current_role() is null then raise exception 'Sin acceso'; end if;
 if from_day is null or to_day is null or to_day<from_day or to_day-from_day>366 then raise exception 'Selecciona un periodo de hasta 367 días'; end if;
 select array_agg(id) into ids from public.employees where private.labor_access(id) and (employee_filter is null or id=employee_filter);
 perform private.labor_close_expired(at_time,coalesce(ids,'{}'::uuid[]));
 return jsonb_build_object('server_now',at_time,'admin',private.is_admin(),
 'self_id',(select id from public.employees where profile_id=auth.uid()),
 'employees',coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object('live',private.labor_day(e.id,(at_time at time zone coalesce((private.labor_schedule(e.id,current_date)).timezone,'Europe/Madrid'))::date,at_time),'last_event',(select id from public.labor_clock_events where employee_id=e.id order by recorded_at desc,id desc limit 1),'closed_shift',(select jsonb_build_object('id',s.id,'missing_out',s.missing_out) from public.shifts s
   where s.employee_id=e.id and (s.ends_at is not null or s.closed_by_request is not null)
     and (s.starts_at at time zone s.timezone)::date=(at_time at time zone s.timezone)::date
   order by s.starts_at desc limit 1),'open_shift',(select to_jsonb(s)||jsonb_build_object('cutoff',private.labor_cutoff(s.starts_at,s.timezone),'break_open',exists(select 1 from public.labor_breaks where shift_id=s.id and ends_at is null)) from public.shifts s where s.employee_id=e.id and ends_at is null and closed_by_request is null))) from public.employees e where e.id=any(ids)),'[]'),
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

create function private.labor_validate_correction_cutoff()
returns trigger language plpgsql set search_path='' as $$
declare start_at timestamptz; end_at timestamptz; z text;
begin
 if new.kind<>'correction' or (tg_op='UPDATE' and new.status<>'approved') then
  return new;
 end if;
 start_at=(new.payload->>'start')::timestamptz;
 end_at=(new.payload->>'end')::timestamptz;
 select timezone into z from public.shifts where id=new.shift_id;
 z=coalesce(z,(private.labor_schedule(new.employee_id,(start_at at time zone 'Europe/Madrid')::date)).timezone,'Europe/Madrid');
 if end_at>private.labor_cutoff(start_at,z) then
  raise exception 'La corrección debe terminar el mismo día, como máximo a las 23:59.';
 end if;
 return new;
end $$;

create trigger labor_correction_cutoff
before insert or update of status on public.labor_requests
for each row execute function private.labor_validate_correction_cutoff();

create or replace function public.labor_resolve(request_id uuid,decision text,note text default '') returns void language plpgsql security definer set search_path='' as $$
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
  if r.kind='correction' then perform private.labor_close_expired(clock_timestamp(),array[e]); end if;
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
    if exists(select 1 from public.labor_breaks where shift_id=s.id and (starts_at<ns or starts_at>=ne or (not closed_at_cutoff and coalesce(ends_at,ne)>ne))) then raise exception 'La corrección deja descansos fuera de la jornada'; end if;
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
