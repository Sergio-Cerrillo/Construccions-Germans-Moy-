import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema storage;
create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated; grant select,insert on storage.objects to authenticated;`)
await db.exec(readFileSync(process.argv[2],'utf8'))
await db.exec(readFileSync(new URL('../supabase/migrations/202611230003_profile_self_read.sql', import.meta.url),'utf8'))
await db.exec(readFileSync(new URL('../supabase/migrations/202611230004_create_worker.sql', import.meta.url),'utf8'))
await db.exec(readFileSync(new URL('../supabase/migrations/202611230005_worker_fields.sql', import.meta.url),'utf8'))
// Reproduce the original boolean-ID audit failure, then verify the repair.
await assert.rejects(db.exec("insert into public.company_settings(id,name) values (true,'Test')"), /record_id/)
await db.exec(readFileSync(new URL('../supabase/migrations/202611230002_audit_record_id_text.sql', import.meta.url),'utf8'))
await db.exec("insert into public.company_settings(id,name) values (true,'Test')")
await db.exec("update public.company_settings set name = 'Updated' where id = true")
await db.exec("delete from public.company_settings where id = true")
const audit = await db.query("select record_id, action from public.audit_log where table_name = 'company_settings' order by created_at, action")
assert.equal(audit.rows.length,3)
assert.ok(audit.rows.every(row => row.record_id === 'true'))
assert.deepEqual(new Set(audit.rows.map(row => row.action)),new Set(['INSERT','UPDATE','DELETE']))
const ids = {admin:'00000000-0000-0000-0000-000000000001',a:'00000000-0000-0000-0000-000000000002',b:'00000000-0000-0000-0000-000000000003',unknown:'00000000-0000-0000-0000-000000000004'}
for (const [name,id] of Object.entries(ids)) await db.query('insert into auth.users values ($1,$2)',[id,name+'@test.invalid'])
for (const name of ['admin','a','b']) await db.query('insert into public.profiles(id,display_name,role) values ($1,$2,$3)',[ids[name],name,name==='admin'?'admin':'worker'])
for (const name of ['a','b']) await db.query('insert into public.employees(id,profile_id,name) values ($1,$1,$2)',[ids[name],name])
await db.exec(`insert into public.jobs(id,code,title) values ('10000000-0000-0000-0000-000000000001','OBR-1','Obra');
insert into public.job_members(job_id,employee_id) values ('10000000-0000-0000-0000-000000000001','${ids.a}');
insert into public.job_financials(job_id,budget) values ('10000000-0000-0000-0000-000000000001',10000);
insert into public.payrolls(employee_id,period,status) values ('${ids.a}','2026-11-01','reviewed'),('${ids.b}','2026-11-01','reviewed');
insert into public.documents(title,employee_id,category,object_path,mime_type,size_bytes,visibility) values
('Nomina A','${ids.a}','payroll','a.pdf','application/pdf',100,'employee'),
('Nomina B','${ids.b}','payroll','b.pdf','application/pdf',100,'employee');
insert into storage.objects(bucket_id,name) values ('company-documents','a.pdf'),('company-documents','b.pdf');`)
async function login(name) { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[name]]); await db.exec('set role authenticated') }
async function count(table) { return (await db.query(`select count(*)::integer n from ${table}`)).rows[0].n }
await login('a')
assert.equal(await count('public.profiles'),1)
assert.equal((await db.query('select id from public.profiles')).rows[0].id,ids.a)
assert.equal(await count('public.employees'),1)
assert.equal(await count('public.payrolls'),1)
assert.equal(await count('public.jobs'),1)
assert.equal(await count('public.job_financials'),0)
assert.equal(await count('public.documents'),1)
assert.equal(await count('storage.objects'),1)
await assert.rejects(db.query("update public.profiles set role = 'admin' where id = $1",[ids.a]))
await assert.rejects(db.query("insert into public.shifts(employee_id) values ($1)",[ids.a]))
await login('b'); assert.equal(await count('public.jobs'),0)
await login('unknown'); assert.equal(await count('public.profiles'),0); assert.equal(await count('public.payrolls'),0)
await login('admin'); assert.equal(await count('public.payrolls'),2)
await db.exec('reset role')
await db.query('update public.profiles set active=false where id=$1',[ids.a])
await login('a'); assert.equal(await count('public.documents'),0); assert.equal(await count('public.jobs'),0)
// Provisioning is server-only, atomic and restricted to active administrators.
await login('admin')
await assert.rejects(db.query("select public.provision_worker($1,$2,'New worker','')",[ids.admin,ids.unknown]), /permission denied/)
await db.exec('reset role; set role service_role')
await assert.rejects(db.query("select public.provision_worker($1,$2,'New worker','')",[ids.b,ids.unknown]), /Acceso denegado/)
await db.query("select public.provision_worker($1,$2,'New worker','Albañil')",[ids.admin,ids.unknown])
await db.exec('reset role')
assert.equal((await db.query('select role from public.profiles where id=$1',[ids.unknown])).rows[0].role,'worker')
assert.equal((await db.query('select name from public.employees where profile_id=$1',[ids.unknown])).rows[0].name,'New worker')
await db.exec('set role service_role')
await assert.rejects(db.query("select public.provision_worker($1,$2,'Duplicate','')",[ids.admin,ids.unknown]))
await db.exec('reset role')
assert.equal((await db.query('select count(*)::integer n from public.employees where profile_id=$1',[ids.unknown])).rows[0].n,1)
await db.exec('reset role; set role anon')
await assert.rejects(db.query('select * from public.leads'))
console.log('PASS: migration, RLS isolation, private Storage, admin, inactive/missing profile, role escalation and employee write denial')
await db.close()
