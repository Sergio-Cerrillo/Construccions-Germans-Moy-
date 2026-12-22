import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema storage;
create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);`)
for (const file of ['202611230001_initial.sql', '202611230002_audit_record_id_text.sql', '202611230006_save_quote.sql', '202611230007_convert_quote_to_job.sql', '202611230008_quote_line_discounts.sql', '202611230009_invoice_drafts.sql', '202611230010_manual_document_numbers.sql','202611240011_client_engagements.sql','202611240012_quote_sections.sql','202611240013_crm_deletion.sql','202611240014_delete_job.sql']) await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'))
const user = '00000000-0000-0000-0000-000000000001'
const id = '00000000-0000-0000-0000-000000000002'
await db.exec(`insert into auth.users values ('${user}'); insert into public.profiles(id,display_name,role) values ('${user}','Admin','admin'); insert into public.quotes(id,code,title) values ('${id}','TEST','Original');`)
await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user])
const payload = { id, code: 'PRE-TEST-1', title: 'Reforma', discount: 0, tax: 21, lines: [{chapter: 'Obra', title: 'Puertas', qty: 3, unit: 'ud', cost: 40, price: 100}] }
const save = (p, accept = false) => db.query('select public.save_quote($1::jsonb,$2)', [JSON.stringify(p), accept])
await assert.rejects(db.query('select public.convert_quote_to_job($1)', [id]), /Acepta/)
await assert.rejects(save({ ...payload, code: '' }), /número de presupuesto/)
await save(payload)
await assert.rejects(db.query("insert into public.quotes(code,title) values (' pre-test-1 ','Duplicado')"), /duplicate key/)
assert.equal(Number((await db.query('select quantity * unit_price total from public.quote_lines')).rows[0].total), 300)
await assert.rejects(save({...payload, title: 'Invalid', lines: [{...payload.lines[0], qty: -1}]}))
assert.equal((await db.query('select title from public.quotes')).rows[0].title, 'Reforma')
assert.equal(Number((await db.query('select quantity from public.quote_lines')).rows[0].quantity), 3)
await save({...payload, lines: [{...payload.lines[0], qty: 4}]}, true)
assert.equal((await db.query('select status from public.quotes')).rows[0].status, 'accepted')
assert.equal(Number((await db.query('select quantity from public.quote_lines')).rows[0].quantity), 4)
const conversion = await db.query('select public.convert_quote_to_job($1) id', [id])
const again = await db.query('select public.convert_quote_to_job($1) id', [id])
assert.equal(conversion.rows[0].id, again.rows[0].id)
assert.equal((await db.query('select count(*)::int n from public.jobs')).rows[0].n, 1)
assert.equal((await db.query('select status from public.jobs')).rows[0].status, 'planning')
assert.equal(Number((await db.query('select budget from public.job_financials')).rows[0].budget), 400)
assert.equal(Number((await db.query('select planned_cost from public.job_financials')).rows[0].planned_cost), 160)
assert.equal((await db.query('select count(*)::int n from public.job_tasks')).rows[0].n, 2)
await assert.rejects(save(payload), /aceptado/)
await db.query("select set_config('request.jwt.claim.sub','',false)")
await assert.rejects(save(payload), /permiso/)
await assert.rejects(db.query('select public.convert_quote_to_job($1)', [id]), /permiso/)
await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user])
const discountedId = '00000000-0000-0000-0000-000000000003'
await db.query("insert into public.quotes(id,code,title) values ($1,'DISCOUNT','Descuentos')", [discountedId])
await save({ ...payload, id: discountedId, code: 'PRE-TEST-2', discount: 5, lines: [{ ...payload.lines[0], discount: 20 }] }, true)
const discounted = await db.query('select public.convert_quote_to_job($1) id', [discountedId])
assert.equal(Number((await db.query('select budget from public.job_financials where job_id=$1', [discounted.rows[0].id])).rows[0].budget), 228)
assert.equal(Number((await db.query('select discount_percent from public.quote_lines where quote_id=$1', [discountedId])).rows[0].discount_percent), 20)
await assert.rejects(save({ ...payload, id, lines: [{...payload.lines[0], discount: 101}] }))
const leadId = '00000000-0000-0000-0000-000000000004'
await db.query("insert into public.leads(id,name,email) values ($1,'Cliente prueba','test@example.com')", [leadId])
await db.query('update public.quotes set lead_id=$1 where id=$2', [leadId, discountedId])
const invoiceId = '00000000-0000-0000-0000-000000000005'
const invoice = { id: invoiceId, code: 'FAC-TEST-1', jobId: discounted.rows[0].id, description: 'Factura editada', date: '2026-11-23', due: '2026-12-23', discount: 5, lines: [{ title: 'Partida modificada', qty: 2, unit: 'ud', price: 70, discount: 10, tax: 10 }] }
const saveInvoice = p => db.query('select public.save_invoice_draft($1::jsonb)', [JSON.stringify(p)])
await assert.rejects(saveInvoice({ ...invoice, code: '' }), /número de factura/)
await saveInvoice(invoice)
await assert.rejects(saveInvoice({ ...invoice, id: '00000000-0000-0000-0000-000000000006', code: ' fac-test-1 ' }), /duplicate key/)
assert.equal((await db.query('select code from public.invoices where id=$1', [invoiceId])).rows[0].code, 'FAC-TEST-1')
assert.equal((await db.query('select status from public.invoices where id=$1', [invoiceId])).rows[0].status, 'draft')
assert.equal((await db.query('select count(*)::int n from public.contacts')).rows[0].n, 1)
await saveInvoice({ ...invoice, description: 'Segunda edición' })
assert.equal((await db.query('select count(*)::int n from public.invoices')).rows[0].n, 1)
assert.equal((await db.query('select count(*)::int n from public.invoice_lines')).rows[0].n, 1)
assert.equal((await db.query('select title from public.quote_lines where quote_id=$1', [discountedId])).rows[0].title, 'Puertas')
await assert.rejects(saveInvoice({ ...invoice, description: 'No guardar', lines: [{ ...invoice.lines[0], qty: -1 }] }))
assert.equal((await db.query('select description from public.invoices where id=$1', [invoiceId])).rows[0].description, 'Segunda edición')
await db.query("update public.invoices set status='issued' where id=$1", [invoiceId])
await assert.rejects(saveInvoice(invoice), /Solo se puede editar/)
await db.query("select set_config('request.jwt.claim.sub','',false)")
await assert.rejects(saveInvoice(invoice), /permiso/)
await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user])
const created = await db.query("select public.create_engagement_quote($1,'Reforma completa','PRE-ENG-1',null) id", [leadId])
const quoteOne = created.rows[0].id
const engagement = (await db.query('select engagement_id from public.quotes where id=$1',[quoteOne])).rows[0].engagement_id
const quoteTwo = (await db.query("select public.create_engagement_quote($1,'Trabajos adicionales','PRE-ENG-2',$2) id",[leadId,engagement])).rows[0].id
await save({...payload,id:quoteOne,code:'PRE-ENG-1',sections:[{id:'section1',title:'Albañilería'}],lines:[{...payload.lines[0],chapter:'section1'}]},true)
await save({...payload,id:quoteTwo,code:'PRE-ENG-2'},true)
const singleJob=(await db.query('select public.convert_quote_to_job($1) id',[quoteOne])).rows[0].id
assert.equal((await db.query('select public.convert_quote_to_job($1) id',[quoteTwo])).rows[0].id,singleJob)
assert.equal(Number((await db.query('select budget from public.job_financials where job_id=$1',[singleJob])).rows[0].budget),600)
assert.equal((await db.query('select sections from public.quotes where id=$1',[quoteOne])).rows[0].sections[0].title,'Albañilería')
const otherLead='00000000-0000-0000-0000-000000000008'
await db.query("insert into public.leads(id,name) values($1,'Otro cliente')",[otherLead])
await assert.rejects(db.query("select public.create_engagement_quote($1,'Error','INVALID',$2)",[otherLead,engagement]),/no pertenece/)
// Deletions protect linked records, enforce permissions and remove children atomically.
await assert.rejects(db.query('select public.delete_quote($1)',[quoteTwo]),/obra/)
assert.equal((await db.query('select count(*)::int n from public.quote_lines where quote_id=$1',[quoteTwo])).rows[0].n,1)
await assert.rejects(db.query('select public.delete_client($1)',[leadId]),/presupuestos/)
const removable=(await db.query("select public.create_engagement_quote($1,'Para eliminar','DELETE-1') id",[otherLead])).rows[0].id
await save({...payload,id:removable,code:'DELETE-1'})
const newer=(await db.query("insert into public.quotes(code,title,previous_version_id) values('DELETE-2','Versión posterior',$1) returning id",[removable])).rows[0].id
await assert.rejects(db.query('select public.delete_quote($1)',[removable]),/versiones posteriores/)
await db.query('select public.delete_quote($1)',[newer])
await db.query("select set_config('request.jwt.claim.sub','',false)")
await assert.rejects(db.query('select public.delete_quote($1)',[removable]),/permiso/)
await assert.rejects(db.query('select public.delete_client($1)',[otherLead]),/permiso/)
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user])
await db.query('select public.delete_quote($1)',[removable])
assert.equal((await db.query('select count(*)::int n from public.quote_lines where quote_id=$1',[removable])).rows[0].n,0)
assert.equal((await db.query('select count(*)::int n from public.quotes where id=$1',[removable])).rows[0].n,0)
const emptyEngagement=(await db.query('select id from public.engagements where lead_id=$1',[otherLead])).rows[0].id
await db.query("insert into public.engagement_files(engagement_id,title,author,document_date,object_path,size_bytes) values($1,'Plano','Autor',current_date,'delete-test.pdf',100)",[emptyEngagement])
await assert.rejects(db.query('select public.delete_client($1)',[otherLead]),/documentos/)
await db.query('delete from public.engagement_files where engagement_id=$1',[emptyEngagement])
const linkedJob=(await db.query("insert into public.jobs(code,title,engagement_id) values('DELETE-JOB','Obra vinculada',$1) returning id",[emptyEngagement])).rows[0].id
await assert.rejects(db.query('select public.delete_client($1)',[otherLead]),/obras/)
await db.query('delete from public.jobs where id=$1',[linkedJob])
await db.query("insert into public.lead_notes(lead_id,body) values($1,'Nota')",[otherLead])
await db.query('select public.delete_client($1)',[otherLead])
for(const table of ['lead_notes','engagements'])assert.equal((await db.query(`select count(*)::int n from public.${table} where lead_id=$1`,[otherLead])).rows[0].n,0)
assert.equal((await db.query('select count(*)::int n from public.leads where id=$1',[otherLead])).rows[0].n,0)
await assert.rejects(db.query('select public.delete_client($1)',[otherLead]),/ya no existe/)
await assert.rejects(db.query('select public.delete_quote($1)',[removable]),/ya no existe/)
await db.exec('set role anon')
await assert.rejects(db.query('select public.delete_quote($1)',[quoteTwo]),/permission denied/)
await assert.rejects(db.query('select public.delete_client($1)',[leadId]),/permission denied/)
await db.exec('reset role')
// Reusing a client always allows a distinct independent quote and engagement.
const independent=(await db.query("select public.create_engagement_quote($1,'Otro trabajo','INDEPENDENT') id",[leadId])).rows[0].id
const independentEngagement=(await db.query('select engagement_id from public.quotes where id=$1',[independent])).rows[0].engagement_id
assert.notEqual(independentEngagement,engagement)
await db.query("select set_config('request.jwt.claim.sub','',false)")
await assert.rejects(db.query('select public.delete_job($1)',[singleJob]),/permiso/)
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user])
await assert.rejects(db.query('select public.delete_job($1)',[discounted.rows[0].id]),/facturas/)
assert.equal((await db.query('select count(*)::int n from public.jobs where id=$1',[discounted.rows[0].id])).rows[0].n,1)
await db.query("insert into public.documents(title,job_id,category,object_path,mime_type,size_bytes,visibility) values('Plano',$1,'plan','delete-job-plan.pdf','application/pdf',100,'job')",[singleJob])
await assert.rejects(db.query('select public.delete_job($1)',[singleJob]),/documentos/)
await db.query('delete from public.documents where job_id=$1',[singleJob])
await db.query("insert into public.calendar_events(title,job_id,kind,starts_at,ends_at) values('Visita',$1,'visit',now(),now()+interval '1 hour')",[singleJob])
await db.query("insert into public.job_entries(job_id,kind,body) values($1,'Diario','Prueba')",[singleJob])
await db.query('select public.delete_job($1)',[singleJob])
for(const table of ['job_tasks','job_entries','job_members','job_financials','calendar_events'])assert.equal((await db.query(`select count(*)::int n from public.${table} where job_id=$1`,[singleJob])).rows[0].n,0)
assert.equal((await db.query('select count(*)::int n from public.jobs where id=$1',[singleJob])).rows[0].n,0)
assert.equal((await db.query('select count(*)::int n from public.quotes where id=$1',[quoteTwo])).rows[0].n,1)
await db.query('select public.delete_quote($1)',[quoteTwo])
await assert.rejects(db.query('select public.delete_job($1)',[singleJob]),/ya no existe/)
await db.exec('set role anon')
await assert.rejects(db.query('select public.delete_job($1)',[id]),/permission denied/)
await db.exec('reset role')
await db.exec(readFileSync('supabase/migrations/202611240015_delete_job_cascade.sql','utf8'))
await db.query("select set_config('request.jwt.claim.sub','',false)")
await assert.rejects(db.query('select public.delete_job_cascade($1)',[discounted.rows[0].id]),/permiso/)
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user])
const deletionJob=discounted.rows[0].id
await db.query("insert into public.payments(invoice_id,amount,paid_on,direction,idempotency_key) values($1,10,current_date,'incoming',gen_random_uuid())",[invoiceId])
const credit=(await db.query("insert into public.invoices(code,contact_id,kind,original_invoice_id,status,issued_on) select 'DELETE-CREDIT',contact_id,'credit',id,'issued',current_date from public.invoices where id=$1 returning id",[invoiceId])).rows[0].id
await db.query("insert into public.invoice_lines(invoice_id,title,quantity,unit_price) values($1,'Rectificación',1,10)",[credit])
await db.query("insert into public.documents(title,job_id,category,object_path,mime_type,size_bytes,visibility) values('Plano',$1,'plan','cascade-plan.pdf','application/pdf',100,'job')",[deletionJob])
// Build linked purchasing, stock, labor and costs; unrelated works remain intact.
const material=(await db.query("insert into public.materials(name,unit) values('Material prueba','ud') returning id")).rows[0].id
const warehouse=(await db.query("insert into public.warehouses(name) values('Almacén prueba') returning id")).rows[0].id
const contact=(await db.query('select contact_id from public.invoices where id=$1',[invoiceId])).rows[0].contact_id
const purchase=(await db.query("insert into public.purchase_orders(code,job_id,supplier_id) values('CASCADE-PURCHASE',$1,$2) returning id",[deletionJob,contact])).rows[0].id
const purchaseLine=(await db.query('insert into public.purchase_lines(purchase_order_id,material_id,quantity,unit_cost) values($1,$2,2,10) returning id',[purchase,material])).rows[0].id
const movement=(await db.query("insert into public.stock_movements(material_id,warehouse_id,job_id,purchase_line_id,quantity,reason,idempotency_key) values($1,$2,$3,$4,-1,'Consumo',gen_random_uuid()) returning id",[material,warehouse,deletionJob,purchaseLine])).rows[0].id
const otherMovement=(await db.query("insert into public.stock_movements(material_id,warehouse_id,job_id,purchase_line_id,quantity,reason,idempotency_key) values($1,$2,$3,$4,-1,'Otra obra',gen_random_uuid()) returning id",[material,warehouse,conversion.rows[0].id,purchaseLine])).rows[0].id
const employee=(await db.query("insert into public.employees(name) values('Empleado prueba') returning id")).rows[0].id
const report=(await db.query("insert into public.work_reports(employee_id,job_id,worked_on,hours,body) values($1,$2,current_date,2,'Trabajo') returning id",[employee,deletionJob])).rows[0].id
await db.query("insert into public.job_costs(job_id,amount,incurred_on,kind,work_report_id) values($1,20,current_date,'labor',$2)",[deletionJob,report])
await db.query("insert into public.job_costs(job_id,amount,incurred_on,kind,stock_movement_id) values($1,10,current_date,'material',$2)",[deletionJob,movement])
const invoiceLine=(await db.query('select id from public.invoice_lines where invoice_id=$1',[invoiceId])).rows[0].id
const outsideCost=(await db.query("insert into public.job_costs(job_id,amount,incurred_on,kind,invoice_line_id) values($1,10,current_date,'expense',$2) returning id",[conversion.rows[0].id,invoiceLine])).rows[0].id
await assert.rejects(db.query('select public.delete_job_cascade($1)',[deletionJob]),/foreign key/)
assert.equal((await db.query('select count(*)::int n from public.payments where invoice_id=$1',[invoiceId])).rows[0].n,1)
assert.equal((await db.query('select count(*)::int n from public.job_costs where job_id=$1',[deletionJob])).rows[0].n,2)
await db.query('delete from public.job_costs where id=$1',[outsideCost])
await db.query('select public.delete_job_cascade($1)',[deletionJob])
for(const table of ['job_costs','work_reports','stock_movements','purchase_orders','job_entries','job_tasks','job_members','calendar_events','job_financials'])assert.equal((await db.query(`select count(*)::int n from public.${table} where job_id=$1`,[deletionJob])).rows[0].n,0)
assert.equal((await db.query('select count(*)::int n from public.purchase_lines where id=$1',[purchaseLine])).rows[0].n,0)
assert.equal((await db.query('select purchase_line_id from public.stock_movements where id=$1',[otherMovement])).rows[0].purchase_line_id,null)

for(const table of ['jobs','invoices'])assert.equal((await db.query(`select count(*)::int n from public.${table} where id=$1`,[table==='jobs'?deletionJob:invoiceId])).rows[0].n,0)
assert.equal((await db.query('select count(*)::int n from public.invoices where id=$1',[credit])).rows[0].n,0)
assert.equal((await db.query('select count(*)::int n from public.payments where invoice_id=$1',[invoiceId])).rows[0].n,0)
assert.equal((await db.query('select count(*)::int n from public.invoice_lines where invoice_id=any($1::uuid[])',[[invoiceId,credit]])).rows[0].n,0)
assert.equal((await db.query('select count(*)::int n from public.documents where job_id=$1',[deletionJob])).rows[0].n,0)
assert.equal((await db.query('select object_path from public.job_deletion_files where job_id=$1',[deletionJob])).rows[0].object_path,'cascade-plan.pdf')
assert.equal((await db.query('select count(*)::int n from public.quotes where id=$1',[discountedId])).rows[0].n,1)
assert.equal((await db.query('select count(*)::int n from public.jobs where id=$1',[conversion.rows[0].id])).rows[0].n,1)
await db.exec('set role authenticated')
await assert.rejects(db.query('select * from public.job_deletion_files'),/permission denied/)
await db.exec('reset role; set role anon')
await assert.rejects(db.query('select public.delete_job_cascade($1)',[id]),/permission denied/)
await db.exec('reset role')
console.log('OK: full work deletion with invoices, payments, credit notes and documents; authorization; independent clients and quote workflows')
await db.close()
