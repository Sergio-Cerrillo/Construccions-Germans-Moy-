const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function harness({ role = 'Dirección', fail = false, tables = {}, rpcError = null, adminClient = null } = {}) {
  const writes = []
  const reads = []
  const pages = []
  const db = { rpc: async (name, args) => { writes.push({ rpc: name, args }); return { error: rpcError } }, from(table) {
    let bounds
    const chain = {
      select(columns) { reads.push({table,columns}); return chain }, order() { return chain }, range(from,to) { bounds = [from,to]; pages.push({table,from,to}); return chain }, eq() { return chain },
      single() { return chain },
      insert(value) { writes.push({ table, value }); return chain },
      update(value) { writes.push({ table, value }); return chain },
      then(resolve, reject) { return Promise.resolve({ data: bounds ? (tables[table] || []).slice(bounds[0],bounds[1]+1) : tables[table] || [], error: fail ? { message: 'database unavailable' } : null }).then(resolve, reject) },
    }
    return chain
  } }
  const source = fs.readFileSync('features/admin/crm/actions.ts', 'utf8')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', compiled)(id => {
    if (id.includes('auth/session')) return { getPrivateSession: async () => role ? { role, userId: 'user-1' } : null }
    if (id.includes('supabase/admin')) return { hasAdminKey: () => Boolean(adminClient), createAdminClient: () => adminClient }
    if (id.includes('supabase/server')) return { createClient: async () => db }
    if (id.includes('state/crm-resources')) {
      const resourceModule = { exports: {} }
      new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('features/admin/shared/state/crm-resources.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(require, resourceModule, resourceModule.exports)
      return resourceModule.exports
    }
    if (id.includes('utils/document-number')) {
      const numberModule = { exports: {} }
      new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('features/admin/shared/utils/document-number.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(require, numberModule, numberModule.exports)
      return numberModule.exports
    }
    if (id.includes('facturacion/draft')) {
      const draftModule = { exports: {} }
      new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('features/admin/facturacion/draft.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(require, draftModule, draftModule.exports)
      return draftModule.exports
    }
    if (id.includes('empty-state')) return { emptyState: () => ({}) }
    throw new Error(id)
  }, mod, mod.exports)
  return { ...mod.exports, writes, reads, pages }
}
const request = { type: 'lead.create', name: ' Marta ', email: 'marta@example.com', phone: '600123456', service: 'Reforma', message: 'Reformar cocina' }

test('saves a request with the authenticated owner and trims input', async () => {
  const h = harness()
  await h.saveCRM(request)
  assert.equal(h.writes.length, 1)
  assert.equal(h.writes[0].table, 'leads')
  assert.equal(h.writes[0].value.name, 'Marta')
  assert.equal(h.writes[0].value.owner_id, 'user-1')
})
test('rejects anonymous and worker mutations before accessing data', async () => {
  for (const role of [null, 'Operario']) {
    const h = harness({ role })
    await assert.rejects(h.saveCRM(request), /permiso/)
    await assert.rejects(h.loadCRM(), /permiso/)
    assert.equal(h.writes.length, 0)
  }
})
test('rejects invalid input without writing', async () => {
  for (const change of [{ email: 'invalid' }, { name: ' ' }, { phone: '0'.repeat(31) }]) {
    const h = harness()
    await assert.rejects(h.saveCRM({ ...request, ...change }))
    assert.equal(h.writes.length, 0)
  }
})
test('database failures never return success', async () => {
  const h = harness({ fail: true })
  await assert.rejects(h.saveCRM(request), /No se ha guardado/)
  await assert.rejects(h.loadCRM(), /cargar/)
})
test('reload reconstructs requests and their persisted notes', async () => {
  const h = harness({ tables: {
    leads: [{ id: 'l1', name: 'Marta', owner_id: 'user-1', status: 'visit', received_at: '2026-11-23' }],
    profiles: [{ id: 'user-1', display_name: 'Admin' }],
    lead_notes: [{ lead_id: 'l1', body: 'Visita concertada', created_at: '2026-11-23' }],
  } })
  const state = await h.loadCRM()
  assert.equal(state.leads[0].status, 'Visita')
  assert.equal(state.leads[0].owner, 'Admin')
  assert.match(state.leads[0].notes[0], /Visita concertada/)
})
test('notes are saved with authenticated authorship', async () => {
  const h = harness({ tables: { profiles: [{ id: 'user-1', display_name: 'Admin' }] } })
  await h.saveCRM({ type: 'lead.update', id: 'l1', status: 'Visita', owner: 'user-1', note: ' Llamada ' })
  assert.equal(h.writes[0].table, 'leads')
  assert.equal(h.writes[0].value.status, 'visit')
  assert.equal(h.writes[1].table, 'lead_notes')
  assert.equal(h.writes[1].value.author_id, 'user-1')
})

test('saving or loading quote data never loads unrelated tables', async () => {
  const h=harness()
  await h.loadCRM(['quotes'])
  assert.deepEqual(h.reads.map(r=>r.table),['quotes'])
  assert.ok(!h.reads[0].columns.includes('*'))
  assert.ok(!h.reads[0].columns.includes('customer_snapshot'))
})
test('attachment refresh only loads metadata and never downloads PDF bytes', async () => {
  const h=harness()
  await h.loadCRM(['files'])
  assert.deepEqual(h.reads.map(r=>r.table),['engagement_files'])
})
test('a job-only refresh retains its customer relationship without fetching all quotes', async () => {
  const h=harness({tables:{jobs:[{id:'j1',quote_id:'q1',lead_id:'l1',title:'Obra',status:'active',progress:20,job_quote_links:[{quote_id:'q2'}]}]}})
  const state=await h.loadCRM(['jobs'])
  assert.deepEqual(h.reads.map(r=>r.table),['jobs'])
  assert.equal(state.jobs[0].leadId,'l1')
  assert.deepEqual(state.jobs[0].linkedQuoteIds,['q2'])
})


test('creates an independent quote for an existing client without reusing an engagement', async () => {
  const h = harness({ tables: { leads: {id:'client-1',contact_id:'contact-1'} } })
  await h.saveCRM({type:'quote.create',leadId:'client-1',title:'Nuevo trabajo',code:'2026-42'})
  assert.deepEqual(h.writes[0],{rpc:'workspace_quote_create',args:{p_lead:'client-1',p_title:'Nuevo trabajo',p_code:'2026-42'}})
})
test('rejects an engagement belonging to another client before creating a quote', async () => {
  const h = harness({tables:{leads:{id:'client-1'},engagements:{id:'engagement-2',lead_id:'client-2'}}})
  await assert.rejects(h.saveCRM({type:'quote.create',leadId:'client-1',title:'Trabajo',code:'42',engagementId:'engagement-2'}),/no pertenece/)
  assert.equal(h.writes.length,0)
})
test('explains missing creation RPC and preserves database validation errors', async () => {
  for(const [rpcError,expected] of [[{code:'PGRST202'},/202611240016/],[{code:'P0001',message:'El encargo no pertenece al cliente'},/no pertenece/],[{code:'23505'},/Ya existe/]]) {
    const h=harness({tables:{leads:{id:'client-1'}},rpcError})
    await assert.rejects(h.saveCRM({type:'quote.create',leadId:'client-1',title:'Trabajo',code:'42'}),expected)
  }
})
test('job deletion uses the guarded RPC and reports missing migration', async () => {
  const h=harness()
  await h.saveCRM({type:'job.delete',id:'job-1'})
  assert.deepEqual(h.writes[0],{rpc:'delete_empty_job',args:{p_id:'job-1'}})
  await assert.rejects(harness({rpcError:{code:'PGRST202'}}).saveCRM({type:'job.delete',id:'job-1'}),/202611260022/)
  await assert.rejects(harness({role:'Operario'}).saveCRM({type:'job.delete',id:'job-1'}),/permiso/)
})

test('file cleanup happens after successful deletion and failed storage cleanup remains retryable', async () => {
  for(const failStorage of [false,true]) {
    const removed=[],cleared=[]
    const files=[{id:'file-1',bucket_id:'company-documents',object_path:'job/plan.pdf'}]
    const adminClient={
      from:()=>({select:()=>({order:()=>({limit:async()=>({data:files,error:null})})}),delete:()=>({in:async(key,ids)=>{cleared.push(...ids);return {error:null}}})}),
      storage:{from:bucket=>({remove:async paths=>{removed.push({bucket,paths});return {error:failStorage?new Error('offline'):null}}})},
    }
    const h=harness({adminClient})
    assert.equal(await h.saveCRM({type:'job.delete',id:'job-1'}),true)
    assert.deepEqual(removed,[{bucket:'company-documents',paths:['job/plan.pdf']}])
    assert.deepEqual(cleared,failStorage?[]:['file-1'])
  }
})

test('creates an unassigned quote without fetching any clients',async()=>{
 const h=harness()
 await h.saveCRM({type:'quote.create',leadId:'',title:'Sin asignar',code:'B-1'})
 assert.deepEqual(h.reads,[])
 assert.deepEqual(h.writes[0],{rpc:'workspace_quote_create',args:{p_lead:null,p_title:'Sin asignar',p_code:'B-1'}})
})
test('a client only requires a name; contact fields are optional',async()=>{
 const h=harness()
 await h.saveCRM({type:'lead.create',name:'Cliente',email:'',phone:'',service:'',message:''})
 assert.equal(h.writes[0].value.name,'Cliente')
})
test('loads unassigned quotes and appointments without discarding them',async()=>{
 const h=harness({tables:{quotes:[{id:'q1',lead_id:null,title:'Nuevo',status:'draft',quote_lines:[]}],calendar_events:[{id:'event1',title:'Llamar',starts_at:'2026-11-25T09:00:00Z',ends_at:'2026-11-25T10:00:00Z',lead_id:null,kind:'Llamada'}]}})
 const data=await h.loadCRM(['quotes','events'])
 assert.equal(data.quotes[0].leadId,'')
 assert.equal(data.events[0].title,'Llamar')
 assert.deepEqual(h.reads.map(r=>r.table),['quotes','calendar_events'])
})

test('loads every data page without depending on the project row limit', async () => {
  const events = Array.from({length: 501}, (_, id) => ({id,kind:'Visita',title:'Visita'}))
  const h = harness({ tables: { calendar_events: events } })
  assert.equal((await h.loadCRM(['events'])).events.length, 501)
  assert.deepEqual(h.pages.map(page => page.from), [0,250,500])
})

test('worker can load assigned operational collections but cannot request commercial collections', async () => {
  const h = harness({ role:'Operario', tables:{jobs:[{id:'active'},{id:'archived',archived_at:'2026-12-15'}]} })
  assert.deepEqual((await h.loadCRM(['jobs','events'])).jobs.map(job => job.id), ['active'])
  await assert.rejects(h.loadCRM(['invoices']), /permiso/)
  assert.deepEqual(h.reads.map(read => read.table), ['jobs','calendar_events'])
})
