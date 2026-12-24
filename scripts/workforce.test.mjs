import {PGlite} from '@electric-sql/pglite'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;create schema cron;
create table cron.jobs(name text, schedule text, command text);
create function cron.schedule(text,text,text) returns bigint language sql as $$
 insert into cron.jobs values($1,$2,$3) returning 1::bigint
$$;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);`)
const legacyDirector = '00000000-0000-0000-0000-000000000022'
const legacyManager = '00000000-0000-0000-0000-000000000023'
for (const file of readdirSync('supabase/migrations').filter(name=>name.endsWith('.sql')).sort()) {
  if (file.startsWith('202611260022')) {
    await db.query("insert into auth.users values($1,'legacy-admin@test'),($2,'legacy-worker@test')",[legacyDirector,legacyManager])
    await db.query("insert into public.profiles(id,display_name,role) values($1,'Previous director','director'),($2,'Previous manager','site_manager')",[legacyDirector,legacyManager])
    await db.query("insert into public.employees(profile_id,name) values($1,'Previous manager')",[legacyManager])
  }
  // PGlite has no pg_cron background worker. Keep the scheduling call and run its command explicitly.
  let migration=readFileSync(`supabase/migrations/${file}`,'utf8')
  if(file.startsWith('202611260023')) {
    await db.exec(`create function private.test_clock() returns timestamptz language sql as $$
      select coalesce(nullif(current_setting('labor.test_time',true),'')::timestamptz,clock_timestamp())
    $$`)
    migration=migration.replace('create extension if not exists pg_cron;', '')
  }
  if(file.startsWith('202611260023') || file.startsWith('202612230027')) {
    migration=migration
      .replaceAll('clock_timestamp()', 'private.test_clock()')
      .replaceAll('statement_timestamp()', 'private.test_clock()')
  }
  await db.exec(migration)
}
assert.deepEqual((await db.query('select role from public.profiles where id in ($1,$2) order by id',[legacyDirector,legacyManager])).rows.map(row=>row.role), ['admin','worker'])
assert.equal((await db.query('select count(*)::int as total from public.employees where profile_id=$1',[legacyManager])).rows[0].total, 1)
const admin='00000000-0000-0000-0000-000000000001',worker='00000000-0000-0000-0000-000000000002',other='00000000-0000-0000-0000-000000000003'
await db.query("insert into auth.users values($1,'a@test'),($2,'w@test'),($3,'o@test')",[admin,worker,other])
await db.query("insert into public.profiles(id,display_name,role) values($1,'Admin','admin'),($2,'Worker','worker'),($3,'Other','worker')",[admin,worker,other])
const employee=(await db.query("insert into public.employees(profile_id,name) values($1,'Worker') returning id",[worker])).rows[0].id
const employee2=(await db.query("insert into public.employees(profile_id,name) values($1,'Other') returning id",[other])).rows[0].id
const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
const key=()=>crypto.randomUUID()
await as(admin)
const week={'1':[[480,960]],'2':[[480,960]],'3':[[480,960]],'4':[[480,960]],'5':[[480,960]]}
await db.query('select public.labor_config($1,$2,$3)',['schedule',{employee_id:employee,valid_from:'2020-01-01',timezone:'Europe/Madrid',week,contract_kind:'full',vacation_days:30,vacation_basis:'calendar',reason:'Configuración inicial'},key()])
await as(worker)
const load=async()=> (await db.query("select public.labor_load(current_date,current_date) data")).rows[0].data
let data=await load();assert.equal(data.employees.length,1);assert.equal(data.self_id,employee)
const ck=key();const entry=(await db.query("select public.labor_clock('in',$1,null) id",[ck])).rows[0].id
assert.equal((await db.query("select public.labor_clock('in',$1,null) id",[ck])).rows[0].id,entry)
await assert.rejects(db.query("select public.labor_clock('in',$1,null)",[key()]),/estado/)
await assert.rejects(db.query("select public.labor_clock('in',$1,$2)",[key(),entry]),/abierta/)
const pause=(await db.query("select public.labor_clock('break',$1,$2) id",[key(),entry])).rows[0].id
const back=(await db.query("select public.labor_clock('return',$1,$2) id",[key(),pause])).rows[0].id
await db.query("select public.labor_clock('out',$1,$2)",[key(),back])
data=await load();assert.equal(data.employees[0].open_shift,null);assert.equal(data.shifts[0].breaks.length,1)
assert.ok(data.days[0].worked>=0)
assert.equal(data.employees[0].closed_shift.id,data.shifts[0].id)
await assert.rejects(db.query("select public.labor_clock('in',$1,$2)",[key(),data.employees[0].last_event]),/ya está cerrada/)

const request=async doc=>(await db.query('select public.labor_request($1,$2) id',[doc,key()])).rows[0].id
const vacation=await request({kind:'holiday',start:'2027-01-11',end:'2027-01-12'})
// Future pending requests must appear immediately to both parties, outside the loaded calendar range.
data=await load();assert.ok(data.requests.some(r=>r.id===vacation&&r.status==='pending'))
assert.equal(data.requests.find(r=>r.id===vacation).absence.starts_on,'2027-01-11')
await as(other);assert.ok(!(await load()).requests.some(r=>r.id===vacation))
await as(admin)
assert.ok((await load()).requests.some(r=>r.id===vacation&&r.status==='pending'))
await assert.rejects(db.query("select public.labor_resolve($1,'approved','Acordado')",[vacation]),/Saldo insuficiente/)
await db.query('select public.labor_config($1,$2,$3)',['balance',{employee_id:employee,period:2027,amount:30,reason:'Derecho anual validado'},key()])
await db.query("select public.labor_resolve($1,'approved','Acordado')",[vacation])
await db.query("select public.labor_resolve($1,'approved','Reintento')",[vacation])
let ledger=(await db.query('select * from public.labor_vacation_ledger where request_id=$1',[vacation])).rows;assert.equal(ledger.length,1);assert.equal(Number(ledger[0].amount),-2)
let agenda=(await db.query("select public.labor_agenda('2027-01-01','2027-01-31') data")).rows[0].data;assert.equal(agenda.length,1);assert.equal(agenda[0].kind,'Vacaciones')
await as(worker)
const cancel=await request({kind:'cancellation',target_id:vacation})
await as(admin);await db.query("select public.labor_resolve($1,'approved','Cancelación acordada')",[cancel])
assert.equal((await db.query("select public.labor_agenda('2027-01-01','2027-01-31') data")).rows[0].data.length,0)
assert.equal(Number((await db.query('select sum(amount) n from public.labor_vacation_ledger where employee_id=$1',[employee])).rows[0].n),30)
await as(worker)
const it=await request({kind:'sick',start:'2027-02-01',end:'2027-02-03',reason:''})
assert.equal((await db.query('select status from public.labor_requests where id=$1',[it])).rows[0].status,'communicated')
await as(admin);await assert.rejects(db.query("select public.labor_resolve($1,'rejected','No autorizada')",[it]),/resuelta/)
await as(other);assert.equal((await load()).requests.length,0)
await assert.rejects(db.query("select public.labor_resolve($1,'approved','Ataque')",[vacation]),/acceso/)
await db.exec('set role authenticated')
assert.equal((await db.query('select * from public.labor_vacation_ledger')).rows.length,0)
await assert.rejects(db.query("update public.shifts set starts_at=now()"),/permission denied/)
await assert.rejects(db.query("insert into public.labor_clock_events default values"),/permission denied/)
await db.exec('reset role');await as(worker)
const correction=await request({kind:'correction',start:'2026-01-05T08:00:00Z',end:'2026-01-05T16:00:00Z',reason:'Olvido técnico'})
await as(admin);await db.query("select public.labor_resolve($1,'approved','Comprobado')",[correction])
const corrected=(await db.query("select public.labor_load('2026-01-05','2026-01-05',$1) data",[employee])).rows[0].data
assert.equal(corrected.days[0].worked,480)
await assert.rejects(db.query('delete from public.labor_vacation_ledger'),/inmutable/)
// Corrections retain originals and replace the effective view only.
const original=(await db.query("select id from public.shifts where employee_id=$1 and source like 'correction:%'",[employee])).rows[0].id
await as(worker)
const revise=await request({kind:'correction',shift_id:original,start:'2026-01-05T09:00:00Z',end:'2026-01-05T16:00:00Z',reason:'Entrada verificada'})
await as(admin);await db.query("select public.labor_resolve($1,'approved','Verificación documental')",[revise])
assert.equal((await db.query('select starts_at from public.shifts where id=$1',[original])).rows[0].starts_at.toISOString(),'2026-01-05T08:00:00.000Z')
assert.equal((await db.query("select public.labor_load('2026-01-05','2026-01-05',$1) data",[employee])).rows[0].data.days[0].worked,420)
// DST and overnight: elapsed UTC time differs from local wall-clock time.
for(const [start,end,day,total] of [['2026-03-29T00:00:00Z','2026-03-29T04:00:00Z','2026-03-29',240],['2026-10-25T00:00:00Z','2026-10-25T04:00:00Z','2026-10-25',240]]){
 await as(worker);const r=await request({kind:'correction',start,end,reason:'Jornada en cambio horario'})
 await as(admin);await db.query("select public.labor_resolve($1,'approved','Revisado')",[r])
 const report=(await db.query('select public.labor_load($1,$1,$2) data',[day,employee])).rows[0].data
 assert.equal(report.days[0].worked,total);assert.equal(report.days[0].night,total)
}
await as(worker);await assert.rejects(request({kind:'correction',start:'2026-02-03T21:00:00Z',end:'2026-02-04T05:00:00Z',reason:'Turno nocturno'}),/23:59/)
await as(admin)
// Existing completed overnight shifts retain their historical totals.
const overnightShift=(await db.query("insert into public.shifts(employee_id,starts_at,ends_at) values($1,'2026-02-03T21:00:00Z','2026-02-04T05:00:00Z') returning id",[employee])).rows[0].id
let split=(await db.query("select public.labor_load('2026-02-03','2026-02-04',$1) data",[employee])).rows[0].data
assert.deepEqual(split.days.map(d=>d.worked),[120,360]);assert.equal(split.days.reduce((n,d)=>n+d.night,0),480)
// Configured working days exclude personal holidays, including non-Monday-Friday patterns.
await db.query('select public.labor_config($1,$2,$3)',['schedule',{employee_id:employee2,valid_from:'2020-01-01',timezone:'Atlantic/Canary',week:{'6':[[480,960]],'7':[[480,960]]},contract_kind:'part',vacation_days:22,vacation_basis:'working',reason:'Calendario individual'},key()])
await db.query('select public.labor_config($1,$2,$3)',['holiday',{employee_id:employee2,day:'2027-01-09',name:'Festivo individual'},key()])
await as(other);const workingLeave=await request({kind:'holiday',start:'2027-01-08',end:'2027-01-11'})
assert.equal(Number((await db.query('select units from public.absences where id=(select absence_id from public.labor_requests where id=$1)',[workingLeave])).rows[0].units),1)
// A configured communication permission is registered, not discretionarily approved.
await as(admin)
await db.query('select public.labor_support($1,$2)',['permission',{name:'Permiso comunicado validado',valid_from:'2020-01-01',procedure:'communication',paid:true,duration:2,unit:'hours',legal_reference:'Regla de prueba validada'}])
const permission=(await db.query('select id from public.labor_permission_rules')).rows[0].id
await as(worker);const permissionKey=key(),permissionDoc={kind:'personal',permission_id:permission,start:'2027-03-01',end:'2027-03-01'}
const perm=(await db.query('select public.labor_request($1,$2) id',[permissionDoc,permissionKey])).rows[0].id
assert.equal((await db.query('select status from public.labor_requests where id=$1',[perm])).rows[0].status,'communicated')
const permCancel=await request({kind:'cancellation',target_id:perm})
await as(admin);await db.query("select public.labor_resolve($1,'approved','Cancelación acordada')",[permCancel])
await as(worker);await db.query('select public.labor_request($1,$2)',[permissionDoc,permissionKey])
assert.equal((await db.query('select status from public.absences where id=(select absence_id from public.labor_requests where id=$1)',[perm])).rows[0].status,'cancelled')
// Monthly delivery is distinct from receipt and remains available to the employee only.
await as(admin);await db.query('select public.labor_support($1,$2)',['delivery',{employee_id:employee,period:'2026-01-01'}])
const delivery=(await db.query('select id from public.labor_deliveries where employee_id=$1',[employee])).rows[0].id
await as(other);await db.query('select public.labor_support($1,$2)',['acknowledge',{id:delivery}]);assert.equal((await db.query('select acknowledged_at from public.labor_deliveries where id=$1',[delivery])).rows[0].acknowledged_at,null)
await as(worker);await db.query('select public.labor_support($1,$2)',['acknowledge',{id:delivery}]);assert.ok((await db.query('select acknowledged_at from public.labor_deliveries where id=$1',[delivery])).rows[0].acknowledged_at)
// Approval of a modification atomically cancels the old leave and reallocates the ledger.
await as(worker);const oldLeave=await request({kind:'holiday',start:'2027-06-01',end:'2027-06-02'})
await as(admin);await db.query("select public.labor_resolve($1,'approved','Acordado')",[oldLeave])
await as(worker);const changed=await request({kind:'holiday',replace_id:oldLeave,start:'2027-06-02',end:'2027-06-04'})
await as(admin);await db.query("select public.labor_resolve($1,'approved','Cambio acordado')",[changed])
assert.equal((await db.query('select status from public.labor_requests where id=$1',[oldLeave])).rows[0].status,'cancelled')
assert.equal(Number((await db.query('select sum(amount) n from public.labor_vacation_ledger where employee_id=$1 and period=2027',[employee])).rows[0].n),27)
// Audit history is available to the employee, but other workers cannot read it.
await as(worker);assert.ok((await db.query('select public.labor_request_history($1) data',[changed])).rows[0].data.length>=2)
await as(other);await assert.rejects(db.query('select public.labor_request_history($1)',[changed]),/acceso/)
// Time-limited read-only inspection grants do not expose personal leave reasons or attachments.
await as(admin);await db.query('select public.labor_report_access($1)',[{recipient:other,employee_id:employee,from_day:'2026-01-01',to_day:'2026-01-31',expires_at:new Date(Date.now()+86400000).toISOString(),reason:'Inspección autorizada'}])
const grant=(await db.query('select id from public.labor_report_grants')).rows[0].id
await as(other);const inspection=(await db.query("select public.labor_inspection('2026-01-01','2026-01-31',$1,$2) data",[employee,grant])).rows[0].data
assert.equal(inspection.employees[0].id,employee);assert.deepEqual(inspection.requests,[]);assert.deepEqual(inspection.ledger,[])
await assert.rejects(db.query("select public.labor_inspection('2026-01-01','2026-02-01',$1,$2)",[employee,grant]),/autorización/)
await as(admin);await db.query('select public.labor_report_access($1)',[{revoke_id:grant}]);await as(other)
await assert.rejects(db.query("select public.labor_inspection('2026-01-01','2026-01-31',$1,$2)",[employee,grant]),/autorización/)
// Paid and unpaid breaks are computed separately; partial leave reduces only expected work.
await as(admin)
const calcShift=(await db.query("insert into public.shifts(employee_id,starts_at,ends_at,timezone) values($1,'2026-01-04T08:00Z','2026-01-04T16:00Z','Atlantic/Canary') returning id",[employee2])).rows[0].id
await db.query("insert into public.labor_breaks(shift_id,starts_at,ends_at,paid) values($1,'2026-01-04T10:00Z','2026-01-04T10:30Z',false),($1,'2026-01-04T12:00Z','2026-01-04T12:15Z',true)",[calcShift])
await as(other);await request({kind:'personal',permission_id:permission,start:'2026-01-04',end:'2026-01-04',partial_start:'2026-01-04T11:00Z',partial_end:'2026-01-04T13:00Z'})
const partial=(await db.query("select public.labor_load('2026-01-04','2026-01-04') data")).rows[0].data.days[0]
assert.equal(partial.worked,450);assert.equal(partial.breaks,45);assert.equal(partial.paid_breaks,15);assert.equal(partial.justified,120);assert.equal(partial.expected,360)
// An expired shift and its break close at 23:59, preserving the missing exit.
await as(admin)
const expired=(await db.query("insert into public.shifts(employee_id,starts_at,timezone) values($1,'2026-06-03T20:00Z','Atlantic/Canary') returning id",[employee2])).rows[0].id
await db.query("insert into public.labor_breaks(shift_id,starts_at,paid) values($1,'2026-06-03T22:30Z',false)",[expired])
await db.query("select private.labor_close_expired('2026-06-03T22:58:59Z',array[$1]::uuid[])",[employee2])
assert.equal((await db.query("select ends_at from public.shifts where id=$1",[expired])).rows[0].ends_at,null)
const closureJob=(await db.query("select schedule,command from cron.jobs where name='labor-close-expired-shifts'")).rows[0]
assert.equal(closureJob.schedule,'* * * * *')
await db.exec(closureJob.command)
await db.exec(closureJob.command)
const closed=(await db.query("select s.ends_at, s.missing_out, b.ends_at break_end from public.shifts s join public.labor_breaks b on b.shift_id=s.id where s.id=$1",[expired])).rows[0]
assert.equal(new Date(closed.ends_at).toISOString(),'2026-06-03T22:59:00.000Z')
assert.equal(new Date(closed.break_end).toISOString(),'2026-06-03T22:59:00.000Z')
assert.equal(closed.missing_out,true)
await as(other)
const expiredDay=(await db.query("select public.labor_load('2026-06-03','2026-06-04') data")).rows[0].data.days
assert.ok(expiredDay[0].issues.includes('No ha fichado salida'))
assert.equal(expiredDay[1].worked,0)
const proposed=await request({kind:'correction',shift_id:expired,start:'2026-06-03T20:30Z',end:'2026-06-03T22:45Z',reason:'Horas reales de la jornada'})
assert.equal((await db.query('select status from public.labor_requests where id=$1',[proposed])).rows[0].status,'pending')
assert.equal((await db.query('select count(*)::int as n from public.shift_corrections where shift_id=$1',[expired])).rows[0].n,0)
await assert.rejects(db.query("select public.labor_resolve($1,'approved','Comprobado')",[proposed]),/permiso/)
const nextEntry=(await db.query("select public.labor_clock('in',$1,null) id",[key()])).rows[0].id
await db.query("select public.labor_clock('out',$1,$2)",[key(),nextEntry])
await as(admin)
await db.query("select public.labor_resolve($1,'approved','Comprobado')",[proposed])
assert.equal((await db.query('select count(*)::int as n from public.shift_corrections where shift_id=$1',[expired])).rows[0].n,1)
// Recognised overtime is allocated across midnight for legacy completed shifts.
await db.query('select public.labor_config($1,$2,$3)',['overtime',{shift_id:overnightShift,category:'extra',minutes:480,reason:'Reconocimiento validado'},key()])
split=(await db.query("select public.labor_load('2026-02-03','2026-02-04',$1) data",[employee])).rows[0].data
assert.equal(split.days.reduce((n,d)=>n+d.extra,0),480);assert.equal(split.days.reduce((n,d)=>n+d.ordinary,0),0)
// Deactivation preserves records and denies clock writes.
await db.query('update public.employees set active=false where id=$1',[employee2]);await as(other)
assert.ok((await load()).employees.length);await assert.rejects(db.query("select public.labor_clock('in',$1,null)",[key()]),/activa/)
// Reusable templates persist real weekly schedules and proposals never change dates without acceptance.
await as(admin);const templateKey=key(),templateDoc={name:'Turno de mañana',week,reason:'Plantilla inicial'}
await db.query('select public.labor_config($1,$2,$3)',['template',templateDoc,templateKey]);await db.query('select public.labor_config($1,$2,$3)',['template',templateDoc,templateKey])
assert.equal((await db.query('select count(*) n from public.labor_schedule_templates')).rows[0].n,1)
await as(worker);const proposalRequest=await request({kind:'holiday',start:'2027-09-01',end:'2027-09-02'})
await as(admin);await db.query("select public.labor_propose_dates($1,'2027-09-03','2027-09-04','Alternativa propuesta')",[proposalRequest])
assert.equal((await db.query('select starts_on from public.absences where id=(select absence_id from public.labor_requests where id=$1)',[proposalRequest])).rows[0].starts_on.toISOString().slice(0,10),'2027-09-01')
await as(worker);const acceptKey=key(),accepted=(await db.query('select public.labor_accept_proposal($1,$2) id',[proposalRequest,acceptKey])).rows[0].id
assert.equal((await db.query('select public.labor_accept_proposal($1,$2) id',[proposalRequest,acceptKey])).rows[0].id,accepted)
assert.equal((await db.query('select status from public.labor_requests where id=$1',[accepted])).rows[0].status,'pending')
assert.equal((await db.query('select status from public.labor_requests where id=$1',[proposalRequest])).rows[0].status,'cancelled')
await db.exec('set role anon');await assert.rejects(db.query("select public.labor_load(current_date,current_date)"),/permission denied/)
// Production admin entry points preserve financial history, scope jobs to the assigned
// employee and reject an assignment made against an obsolete team snapshot.
await db.exec('reset role')
await as(admin)
const job = (await db.query("insert into public.jobs(code,title) values('SAFE-ADMIN','Obra protegida') returning id")).rows[0].id
await db.exec('set role authenticated')
await db.query('select public.assign_job_team($1,$2,$3)', [job, [employee], []])
await assert.rejects(db.query('select public.assign_job_team($1,$2,$3)', [job, [employee2], []]), /Otro usuario/)
await as(worker)
assert.equal((await db.query('select id from public.jobs where id=$1', [job])).rows.length, 1)
await assert.rejects(db.query('select public.manage_job_archive($1,true)', [job]), /Sin permiso/)
await as(other)
assert.equal((await db.query('select id from public.jobs where id=$1', [job])).rows.length, 0)
await as(admin)
const appointment = (await db.query("select public.workspace_event_save($1) id", [{
  title: 'Visita de obra', kind: 'Visita', start: '2027-01-15T08:00:00Z', end: '2027-01-15T09:00:00Z', jobId: job, employeeId: employee,
}])).rows[0].id
await as(worker)
assert.equal((await db.query('select job_id, employee_id from public.calendar_events where id=$1', [appointment])).rows[0].employee_id, employee)
await db.exec('reset role')
await as(admin)
const contact = (await db.query("insert into public.contacts(name) values('Cliente de prueba') returning id")).rows[0].id
const invoice = (await db.query("insert into public.invoices(code,job_id,contact_id,kind,issued_on) values('SAFE-FAC',$1,$2,'outgoing',current_date) returning id", [job,contact])).rows[0].id
await db.exec('set role authenticated')
await db.query('select public.manage_job_archive($1,true)', [job])
await assert.rejects(db.query('select public.delete_empty_job($1)', [job]), /historial económico/)
await assert.rejects(db.query('select public.delete_job($1)', [job]), /historial económico/)
await assert.rejects(db.query('select public.delete_job_cascade_internal($1)', [job]), /permission denied/)
await db.query('select public.workspace_invoice_discard($1)', [invoice])
assert.equal((await db.query('select status from public.invoices where id=$1', [invoice])).rows[0].status, 'void')
await as(worker)
assert.equal((await db.query('select id from public.jobs where id=$1', [job])).rows.length, 0)
await as(admin)
await db.query('select public.manage_job_archive($1,false)', [job])
await as(worker)
assert.equal((await db.query('select id from public.jobs where id=$1', [job])).rows.length, 1)
await db.exec('reset role')
// A test invoice must release its quote and client without removing other records.
await as(admin)
const testLead = (await db.query("insert into public.leads(name) values('Cliente temporal') returning id")).rows[0].id
const testQuote = (await db.query("insert into public.quotes(code,title,lead_id,status,accepted_at) values('TEST-Q','Reforma',$1,'accepted',now()) returning id",[testLead])).rows[0].id
const testBill = (await db.query("insert into public.invoices(code,contact_id,lead_id,quote_id,kind,issued_on) values('TEST-778899',$1,$2,$3,'outgoing',current_date) returning id",[contact,testLead,testQuote])).rows[0].id
await db.query("insert into public.invoice_lines(invoice_id,title,quantity,unit_price) values($1,'Reforma',1,960)",[testBill])
await db.exec('set role authenticated')
await db.query("select public.workspace_invoice_pay($1,1161.60,$2)",[testBill,key()])
const removeBill = (amount,phrase)=>db.query("select public.delete_test_invoice(id,updated_at,$2,$3) from public.invoices where id=$1",[testBill,amount,phrase])
await assert.rejects(removeBill(1161.60,''),/PRUEBA/)
await assert.rejects(removeBill(0,'PRUEBA TEST-778899'),/cobros/)
await as(worker)
await assert.rejects(db.query("select public.delete_test_invoice($1,now(),1161.60,'PRUEBA TEST-778899')",[testBill]),/administración/)
await as(admin)
assert.equal((await db.query('select amount from public.payments where invoice_id=$1',[testBill])).rows.length,1)
await removeBill(1161.60,'PRUEBA TEST-778899')
for(const table of ['invoice_lines','payments'])assert.equal((await db.query('select id from public.'+table+' where invoice_id=$1',[testBill])).rows.length,0)
assert.equal((await db.query('select id from public.invoices where id=$1',[testBill])).rows.length,0)
await db.query('select public.delete_quote($1)',[testQuote])
const clientAppointment = (await db.query("insert into public.calendar_events(title,kind,lead_id,starts_at,ends_at) values('Visita','Visita',$1,now(),now()+interval '1 hour') returning id",[testLead])).rows[0].id
await db.query('select public.delete_client($1)',[testLead])
assert.equal((await db.query('select lead_id from public.calendar_events where id=$1',[clientAppointment])).rows[0].lead_id,null)
const onlyNotes = (await db.query("insert into public.leads(name,message) values('Solo notas','Primera observación') returning id")).rows[0].id
await db.query("insert into public.lead_notes(lead_id,body) values($1,'Otra observación')",[onlyNotes])
await db.query('select public.delete_client($1)',[onlyNotes])
assert.equal((await db.query('select id from public.leads where id=$1 union all select id from public.lead_notes where lead_id=$1',[onlyNotes])).rows.length,0)
assert.equal((await db.query("select public.delete_test_invoice(id,updated_at,0,'') from public.invoices where id=$1 and status='void'",[invoice])).rows.length,1)
await db.exec('reset role')
console.log('OK: anulación, borrado de factura de prueba con cobro, presupuesto aceptado y cliente')
// Exactly at 23:59 the old day closes, and at 00:00 a new entry is allowed.
await as(legacyManager)
const setClock=instant=>db.query("select set_config('labor.test_time',$1,false)",[instant])
await setClock('2026-10-25T22:58:59Z')
const lastEntry=(await db.query("select public.labor_clock('in',$1,null) id",[key()])).rows[0].id
await setClock('2026-10-25T22:59:00Z')
await assert.rejects(db.query("select public.labor_clock('out',$1,$2)",[key(),lastEntry]),/No hay una jornada abierta/)
const cutoffDay=(await db.query("select public.labor_load('2026-10-25','2026-10-25') data")).rows[0].data
assert.equal(cutoffDay.employees[0].closed_shift.missing_out,true)
assert.equal(new Date(cutoffDay.shifts[0].ends_at).toISOString(),'2026-10-25T22:59:00.000Z')
await setClock('2026-10-25T23:00:00Z')
await db.query("select public.labor_clock('in',$1,$2)",[key(),lastEntry])
const nextDay=(await db.query("select public.labor_load('2026-10-26','2026-10-26') data")).rows[0].data
assert.equal(nextDay.employees[0].live.day,'2026-10-26')
assert.equal(nextDay.employees[0].closed_shift,null)
assert.ok(nextDay.employees[0].open_shift)

// The employee row and its audit references survive removal from the roster.
const removeEmployee = e => db.query('select public.delete_employee($1,$2)', [e.id,e.updated_at])
const former = nextDay.employees[0]
await db.exec('set role authenticated')
await assert.rejects(removeEmployee(former), /Dirección/)
await as(admin)
await assert.rejects(removeEmployee(former), /jornada abierta/)
await as(legacyManager)
await setClock('2026-10-26T08:00:00Z')
await db.query("select public.labor_clock('out',$1,$2)",[key(),former.last_event])
await as(admin)
const protectedId=(await db.query("insert into public.employees(profile_id,name) values($1,'Dirección') returning id",[admin])).rows[0].id
const roster=(await load()).employees
const protectedEmployee=roster.find(e=>e.id===protectedId)
assert.equal(protectedEmployee.can_delete,false)
await assert.rejects(removeEmployee(protectedEmployee), /administración/)
await assert.rejects(removeEmployee({...former,updated_at:null}), /ha cambiado/)
const openJob=(await db.query("insert into public.jobs(code,title) values('REMOVE','Obra abierta') returning id")).rows[0].id
await db.query('select public.assign_job_team($1,$2,$3)',[openJob,[former.id],[]])
await db.query("insert into public.job_tasks(job_id,title,assigned_to) values($1,'Tarea',$2)",[openJob,former.id])
await db.query("insert into public.calendar_events(title,kind,employee_id,starts_at,ends_at) values('Cita','Visita',$1,'2030-01-01','2030-01-02')",[former.id])
await removeEmployee(former)
await assert.rejects(removeEmployee(former), /plantilla/)
assert.equal((await db.query('select * from public.job_members where job_id=$1',[openJob])).rows.length,0)
assert.equal((await db.query('select assigned_to from public.job_tasks where job_id=$1',[openJob])).rows[0].assigned_to,null)
assert.equal((await db.query("select employee_id from public.calendar_events where title='Cita'")).rows[0].employee_id,null)
const history=(await db.query("select public.labor_load('2026-10-25','2026-10-28',$1) data",[former.id])).rows[0].data
assert.ok(history.employees[0].deleted_at)
assert.equal(history.employees[0].active,false)
assert.equal(history.shifts.length,2)
assert.equal(history.days.length,2)
await assert.rejects(db.query("select public.labor_config('employee',$1,$2)",[{employee_id:former.id,name:'Cambio',active:true,reason:'Prueba'},key()]), /inmutable/)
await removeEmployee(roster.find(e=>e.id===employee2))
await as(legacyManager)
await assert.rejects(load(),/Sin acceso/)
await assert.rejects(db.query("select public.labor_clock('in',$1,null)",[key()]),/Sin acceso/)
console.log('OK: eliminación, permisos, jornada abierta, asignaciones e historial')
await db.close();console.log('PASS workforce: migrations, clock, breaks, retry, stale devices, balances, cancellation/refund, agenda, IT, RLS, immutable corrections, DST, overnight splitting, individual calendars, permission procedures, monthly delivery/receipt')
