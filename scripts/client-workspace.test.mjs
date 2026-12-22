import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);`)
for(const file of ['202611230001_initial.sql','202611230002_audit_record_id_text.sql','202611230006_save_quote.sql','202611230007_convert_quote_to_job.sql','202611230008_quote_line_discounts.sql','202611230009_invoice_drafts.sql','202611230010_manual_document_numbers.sql','202611240011_client_engagements.sql','202611240012_quote_sections.sql','202611240013_crm_deletion.sql','202611240014_delete_job.sql','202611240015_delete_job_cascade.sql','202611240016_client_workspace.sql'])await db.exec(readFileSync(`supabase/migrations/${file}`,'utf8'))
const user='00000000-0000-0000-0000-000000000001',worker='00000000-0000-0000-0000-000000000002'
await db.query("insert into auth.users values($1,'admin@test.invalid'),($2,'worker@test.invalid')",[user,worker])
await db.query("insert into public.profiles(id,display_name,role) values($1,'Administración','admin'),($2,'Trabajador','worker')",[user,worker])
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user])
const client=(await db.query("insert into public.leads(name) values('Cliente habitual') returning id")).rows[0].id
const other=(await db.query("insert into public.leads(name) values('Otro cliente') returning id")).rows[0].id
const count=async(table,where='',args=[])=>Number((await db.query(`select count(*) n from public.${table} ${where}`,args)).rows[0].n)
const quote=(await db.query("select public.workspace_quote_create('NEW-1','Reforma sin asignar',null) id")).rows[0].id
assert.equal((await db.query('select lead_id from public.quotes where id=$1',[quote])).rows[0].lead_id,null)
await db.query('select public.workspace_quote_assign($1,$2)',[quote,client])
await assert.rejects(db.query('select public.workspace_quote_assign($1,$2)',[quote,other]),/otro cliente/)
const quoteTwo=(await db.query("select public.workspace_quote_create('NEW-2','Otro trabajo',$1) id",[client])).rows[0].id
assert.notEqual(quote,quoteTwo)
assert.equal(await count('jobs'),0)
assert.equal(await count('engagements'),0)
await db.query("select public.workspace_client_update($1,'En seguimiento',' Llamar el jueves ')",[client])
assert.equal((await db.query('select status from public.leads where id=$1',[client])).rows[0].status,'contacted')
assert.equal(await count('lead_notes',"where lead_id=$1 and kind='status'",[client]),1)
assert.equal((await db.query("select author_id from public.lead_notes where body='Llamar el jueves'")).rows[0].author_id,user)
await assert.rejects(db.query("select public.workspace_client_update($1,'Estado inventado','No guardar')",[client]),/estado/)
const documents=(await db.query('select public.workspace_client_documents($1) id',[client])).rows[0].id
assert.equal((await db.query('select public.workspace_client_documents($1) id',[client])).rows[0].id,documents)
await db.query("insert into public.engagement_files(engagement_id,title,author,document_date,object_path,size_bytes) values($1,'Presupuesto externo','Otra empresa',current_date,'client/quote.pdf',100)",[documents])
assert.equal(await count('lead_notes',"where lead_id=$1 and kind='document'",[client]),1)
const event={title:'Visita a domicilio',leadId:client,kind:'Visita',start:'2026-11-25T09:00:00+01:00',end:'2026-11-25T10:00:00+01:00',location:'Palma',notes:'Revisar cocina'}
const eventId=(await db.query('select public.workspace_event_save($1::jsonb) id',[event])).rows[0].id
assert.equal((await db.query('select job_id from public.calendar_events where id=$1',[eventId])).rows[0].job_id,null)
assert.equal(await count('lead_notes',"where lead_id=$1 and kind='event'",[client]),1)
await assert.rejects(db.query('select public.workspace_event_save($1::jsonb)',[{...event,end:event.start}]),/posterior/)
const freeEvent=(await db.query('select public.workspace_event_save($1::jsonb) id',[{...event,leadId:'',kind:'Recordatorio'}])).rows[0].id
await db.query('select public.workspace_event_save($1::jsonb)',[{...event,id:eventId,title:'Visita confirmada'}])
await db.query('select public.workspace_event_delete($1)',[freeEvent])
assert.equal(await count('calendar_events','where id=$1',[freeEvent]),0)
const draft={code:'FAC-NEW-1',leadId:client,quoteId:quote,description:'Anticipo',date:'2026-11-25',due:'2026-12-25',kind:'outgoing',discount:0,lines:[{title:'Anticipo reforma',qty:1,unit:'ud',price:100,discount:0,tax:21}]}
const invoice=(await db.query('select public.workspace_invoice_save($1::jsonb) id',[draft])).rows[0].id
assert.equal((await db.query('select job_id from public.invoices where id=$1',[invoice])).rows[0].job_id,null)
assert.equal((await db.query('select quote_id from public.invoices where id=$1',[invoice])).rows[0].quote_id,quote)
assert.equal(await count('jobs'),0)
await db.query('select public.workspace_invoice_save($1::jsonb)',[{...draft,code:'FAC-NEW-2'}])
assert.equal(await count('invoices','where quote_id=$1',[quote]),2)
await assert.rejects(db.query('select public.workspace_invoice_save($1::jsonb)',[{...draft,code:'MISMATCH',leadId:other}]),/otro cliente/)
await assert.rejects(db.query('select public.workspace_invoice_pay($1,10,gen_random_uuid())',[invoice]),/primero/)
await db.query('select public.workspace_invoice_issue($1)',[invoice])
await assert.rejects(db.query('select public.workspace_invoice_save($1::jsonb)',[{...draft,id:invoice}]),/borrador/)
const paymentKey='20000000-0000-0000-0000-000000000001'
await db.query('select public.workspace_invoice_pay($1,50,$2)',[invoice,paymentKey])
await db.query('select public.workspace_invoice_pay($1,50,$2)',[invoice,paymentKey])
assert.equal(await count('payments','where invoice_id=$1',[invoice]),1)
await assert.rejects(db.query('select public.workspace_invoice_pay($1,72,gen_random_uuid())',[invoice]),/saldo/)
await db.query('select public.workspace_invoice_pay($1,71,gen_random_uuid())',[invoice])
const expense={...draft,code:'GASTO-1',kind:'incoming',supplierName:'Materiales SL',leadId:'',quoteId:''}
const expenseId=(await db.query('select public.workspace_invoice_save($1::jsonb) id',[expense])).rows[0].id
await db.query('select public.workspace_invoice_issue($1)',[expenseId])
await db.query('select public.workspace_invoice_pay($1,121,gen_random_uuid())',[expenseId])
assert.equal((await db.query('select direction from public.payments where invoice_id=$1',[expenseId])).rows[0].direction,'outgoing')
assert.equal(await count('lead_notes',"where lead_id=$1 and kind='invoice'",[client]),3)
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[worker])
await assert.rejects(db.query("select public.workspace_quote_create('WORKER','No',null)"),/permiso/i)
await assert.rejects(db.query('select public.workspace_event_save($1::jsonb)',[event]),/permiso/i)
await assert.rejects(db.query('select public.workspace_invoice_save($1::jsonb)',[{...draft,code:'DENIED'}]),/permiso/i)
await assert.rejects(db.query("select public.workspace_client_update($1,'Cliente','')",[client]),/permiso/i)
await db.exec('set role anon')
await assert.rejects(db.query("select public.workspace_quote_create('ANON','No',null)"),/permission denied/)
await db.exec('reset role')
console.log('OK: client-centred quotes, assignment, external PDF/history, events without works, direct/partial invoices, expenses, payments/idempotency and permissions')
// The follow-up workflow persists public notes and accepts a first payment
// directly on a saved invoice, with no separate confirmation action.
await db.exec(readFileSync('supabase/migrations/202611250017_quote_notes_invoice_payments.sql','utf8'))
// Supabase SQL Editor users may rerun this update; all definitions must be replaceable.
await db.exec(readFileSync('supabase/migrations/202611250017_quote_notes_invoice_payments.sql','utf8'))
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user])
const notedQuote=(await db.query("select public.workspace_quote_create('NOTES-1','Trabajo con observaciones',$1) id",[client])).rows[0].id
const notePayload={id:notedQuote,code:'NOTES-1',title:'Trabajo con observaciones',discount:0,tax:21,sections:[{id:'general',title:'Retirada'}],notes:'Incluye retirada y limpieza.\nPlazo acordado: dos semanas.',lines:[{chapter:'general',title:'Retirada de escombros',qty:2,unit:'ud',price:60,cost:20,discount:0}]}
await db.query('select public.workspace_save_quote($1::jsonb,false)',[notePayload])
assert.equal((await db.query('select terms from public.quotes where id=$1',[notedQuote])).rows[0].terms,notePayload.notes)
await assert.rejects(db.query('select public.workspace_save_quote($1::jsonb,false)',[{...notePayload,title:'No guardar',notes:'x'.repeat(5001)}]),/5000/)
assert.equal((await db.query('select title from public.quotes where id=$1',[notedQuote])).rows[0].title,notePayload.title)
await db.query('select public.workspace_save_quote($1::jsonb,true)',[notePayload])
await db.query("select public.workspace_quote_header($1,'NOTES-UPDATED','Observación posterior a la aceptación.')",[notedQuote])
assert.equal((await db.query('select terms from public.quotes where id=$1',[notedQuote])).rows[0].terms,'Observación posterior a la aceptación.')
assert.equal((await db.query('select quantity from public.quote_lines where quote_id=$1',[notedQuote])).rows[0].quantity,'2.0000')
const pendingInvoice=(await db.query('select public.workspace_invoice_save($1::jsonb) id',[{...draft,code:'PAY-DIRECT'}])).rows[0].id
await assert.rejects(db.query('select public.workspace_invoice_pay($1,122,gen_random_uuid())',[pendingInvoice]),/saldo/)
assert.equal((await db.query('select status from public.invoices where id=$1',[pendingInvoice])).rows[0].status,'draft')
const newKey='20000000-0000-0000-0000-000000000002'
await db.query('select public.workspace_invoice_pay($1,25,$2)',[pendingInvoice,newKey])
await db.query('select public.workspace_invoice_pay($1,25,$2)',[pendingInvoice,newKey])
assert.equal((await db.query('select status from public.invoices where id=$1',[pendingInvoice])).rows[0].status,'issued')
assert.equal(await count('payments','where invoice_id=$1',[pendingInvoice]),1)
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[worker])
await assert.rejects(db.query('select public.workspace_save_quote($1::jsonb,false)',[notePayload]),/permiso/i)
await assert.rejects(db.query("select public.workspace_quote_header($1,'DENIED','')",[notedQuote]),/permiso/i)
console.log('OK: quote observations, accepted-quote notes, atomic first payment and authorization')
await db.exec(readFileSync('supabase/migrations/202611250018_invoice_notes.sql','utf8'))
await db.exec(readFileSync('supabase/migrations/202611250018_invoice_notes.sql','utf8'))
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user])
const annotated=(await db.query('select public.workspace_invoice_save_with_notes($1::jsonb) id',[{...draft,code:'INVOICE-NOTES',notes:'Desplazamiento incluido.'}])).rows[0].id
assert.equal((await db.query('select notes from public.invoices where id=$1',[annotated])).rows[0].notes,'Desplazamiento incluido.')
await assert.rejects(db.query('select public.workspace_invoice_save_with_notes($1::jsonb)',[{...draft,code:'NOT-SAVED',notes:'x'.repeat(5001)}]),/5000/)
assert.equal(await count('invoices',"where code='NOT-SAVED'"),0)
await db.query('select public.workspace_invoice_pay($1,25,gen_random_uuid())',[annotated])
const beforeNotes=(await db.query('select status,code,discount_percent from public.invoices where id=$1',[annotated])).rows[0]
await db.query("select public.workspace_invoice_notes($1,'Observación actualizada tras el cobro.')",[annotated])
assert.deepEqual((await db.query('select status,code,discount_percent from public.invoices where id=$1',[annotated])).rows[0],beforeNotes)
assert.equal(await count('payments','where invoice_id=$1',[annotated]),1)
await db.query("select public.workspace_invoice_notes($1,'')",[annotated])
assert.equal((await db.query('select notes from public.invoices where id=$1',[annotated])).rows[0].notes,'')
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[worker])
await assert.rejects(db.query("select public.workspace_invoice_notes($1,'No permitido')",[annotated]),/permiso/i)
console.log('OK: invoice observations persist and can be edited without changing amounts or payments')
await db.close()
