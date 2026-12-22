begin;
create function public.labor_request_history(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.labor_requests;
begin
 select * into r from public.labor_requests where id=target;
 if r.id is null or not private.labor_access(r.employee_id) then raise exception 'Sin acceso'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('at',occurred_at,'actor',actor_id,'previous',before_data->>'status','status',after_data->>'status','resolution',after_data->>'resolution') order by occurred_at) from public.labor_audit where entity='labor_requests' and entity_id=target),'[]');
end $$;
revoke all on function public.labor_request_history(uuid) from public,anon;
grant execute on function public.labor_request_history(uuid) to authenticated;
commit;
begin;
create table public.labor_report_grants(
 id uuid primary key default gen_random_uuid(),recipient uuid not null references public.profiles,
 employee_id uuid not null references public.employees,from_day date not null,to_day date not null,
 expires_at timestamptz not null,revoked_at timestamptz,reason text not null check(length(trim(reason))>=3),
 actor_id uuid not null references public.profiles,created_at timestamptz not null default now(),
 check(to_day>=from_day and to_day-from_day<=366)
);
alter table public.labor_report_grants enable row level security;
revoke all on public.labor_report_grants from public,anon,authenticated;
grant select on public.labor_report_grants to authenticated;
create policy labor_read on public.labor_report_grants for select to authenticated using(private.is_admin() or (recipient=auth.uid() and private.current_role() is not null));
create trigger labor_history after insert or update on public.labor_report_grants for each row execute function private.labor_audit();
create function public.labor_report_access(doc jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.is_admin() then raise exception 'Sin permiso'; end if;
 if nullif(doc->>'revoke_id','') is not null then update public.labor_report_grants set revoked_at=coalesce(revoked_at,now()) where id=(doc->>'revoke_id')::uuid;return; end if;
 if (doc->>'expires_at')::timestamptz>now()+interval '30 days' or (doc->>'expires_at')::timestamptz<=now() then raise exception 'La autorización debe caducar dentro de 30 días'; end if;
 insert into public.labor_report_grants(recipient,employee_id,from_day,to_day,expires_at,reason,actor_id)
 values((doc->>'recipient')::uuid,(doc->>'employee_id')::uuid,(doc->>'from_day')::date,(doc->>'to_day')::date,(doc->>'expires_at')::timestamptz,doc->>'reason',auth.uid());
end $$;
create function public.labor_inspection(from_day date,to_day date,target uuid,grant_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.labor_report_grants; result jsonb;
begin
 if private.current_role() is null then raise exception 'Sin acceso'; end if;
 select * into g from public.labor_report_grants where id=grant_id and recipient=auth.uid() and employee_id=target and revoked_at is null and expires_at>now();
 if g.id is null or from_day<g.from_day or to_day>g.to_day or from_day>to_day then raise exception 'Periodo o empleado fuera de la autorización'; end if;
 insert into public.labor_audit(employee_id,actor_id,entity,entity_id,operation,after_data) values(target,auth.uid(),'inspection_access',g.id,'READ',jsonb_build_object('from',from_day,'to',to_day));
 return jsonb_build_object('server_now',statement_timestamp(),'admin',false,'self_id',null,
 'employees',(select jsonb_build_array(jsonb_build_object('id',id,'name',name,'workplace',workplace)) from public.employees where id=target),
 'days',(select jsonb_agg(private.labor_day(target,d::date,statement_timestamp())) from generate_series(from_day::timestamp,to_day::timestamp,interval '1 day')d),
 'shifts',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('breaks',coalesce((select jsonb_agg(b) from public.labor_breaks b where b.shift_id=s.id),'[]'),'corrections',coalesce((select jsonb_agg(c) from public.shift_corrections c where c.shift_id=s.id),'[]'))) from public.shifts s left join lateral(select corrected_start,corrected_end from public.shift_corrections c where c.shift_id=s.id and c.break_id is null and c.request_id is not null order by c.created_at desc,c.id desc limit 1) effective on true where employee_id=target and coalesce(effective.corrected_start,s.starts_at)<(to_day+1)::timestamp at time zone 'Atlantic/Canary' and coalesce(effective.corrected_end,s.ends_at,now())>=from_day::timestamp at time zone 'Europe/Madrid'),'[]'),
 'schedules',coalesce((select jsonb_agg(to_jsonb(s)-'reason'-'created_by') from public.labor_schedules s where employee_id=target and valid_from<=to_day and valid_from>=coalesce((select max(valid_from) from public.labor_schedules where employee_id=target and valid_from<=from_day),from_day)),'[]'),
 'requests','[]'::jsonb,'ledger','[]'::jsonb,'holidays','[]'::jsonb,'notifications','[]'::jsonb,'audit','[]'::jsonb,'overtime','[]'::jsonb,'agenda','[]'::jsonb,'conflicts','[]'::jsonb);
end $$;
revoke all on function public.labor_report_access(jsonb),public.labor_inspection(date,date,uuid,uuid) from public,anon;
grant execute on function public.labor_report_access(jsonb),public.labor_inspection(date,date,uuid,uuid) to authenticated;
commit;
begin;
create function public.labor_export_access(ids uuid[],details jsonb) returns void language plpgsql security definer set search_path='' as $$
declare e uuid;
begin
 if private.current_role() is null then raise exception 'Sin acceso'; end if;
 foreach e in array ids loop
  if not private.labor_access(e) then raise exception 'Sin acceso'; end if;
  insert into public.labor_audit(employee_id,actor_id,entity,entity_id,operation,after_data) values(e,auth.uid(),'report_export',gen_random_uuid(),'READ',details);
 end loop;
end $$;
revoke all on function public.labor_export_access(uuid[],jsonb) from public,anon;
grant execute on function public.labor_export_access(uuid[],jsonb) to authenticated;
commit;
begin;
create function public.labor_propose_dates(target uuid,start_day date,end_day date,note text) returns void language plpgsql security definer set search_path='' as $$
declare r public.labor_requests;
begin
 if not private.is_admin() then raise exception 'Sin permiso'; end if;
 select * into r from public.labor_requests where id=target for update;
 if r.status not in ('pending','review','documentation') or r.kind not in ('holiday','personal','other') or start_day is null or end_day<start_day or length(trim(note))<3 then raise exception 'Propuesta no válida'; end if;
 if exists(select 1 from public.absences where id=r.absence_id and starts_at is not null) then raise exception 'Para periodos parciales solicita una modificación con las nuevas horas'; end if;
 update public.labor_requests set proposal=jsonb_build_object('start',start_day,'end',end_day,'reason',note),status='review',resolution=note where id=target;
 perform private.labor_notify(r,'Propuesta de fechas alternativas disponible');
end $$;
create function public.labor_accept_proposal(target uuid,key uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare r public.labor_requests; e uuid; prior public.labor_requests;
begin
 select employee_id into e from public.labor_requests where id=target;
 if not private.labor_access(e) or private.current_role() is null then raise exception 'Sin acceso'; end if;
 perform 1 from public.employees where id=e for update;
 select * into r from public.labor_requests where id=target for update;
 select * into prior from public.labor_requests where idempotency_key=key;
 if prior.id is not null then
  if prior.employee_id<>e or (prior.payload->>'proposal_from') is distinct from target::text then raise exception 'Reintento incompatible'; end if;return prior.id;
 end if;
 if r.proposal is null or r.status<>'review' then raise exception 'Propuesta no disponible'; end if;
 update public.absences set status='cancelled' where id=r.absence_id;
 update public.labor_requests set status='cancelled',resolution='Sustituida por solicitud de fechas propuestas' where id=target;
 return public.labor_request(r.payload||jsonb_build_object('start',r.proposal->>'start','end',r.proposal->>'end','proposal_from',target::text,'employee_id',e::text),key);
end $$;
revoke all on function public.labor_propose_dates(uuid,date,date,text),public.labor_accept_proposal(uuid,uuid) from public,anon;
grant execute on function public.labor_propose_dates(uuid,date,date,text),public.labor_accept_proposal(uuid,uuid) to authenticated;
commit;
