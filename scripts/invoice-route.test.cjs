const test=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
function harness({role='Dirección',record={},missing=false,throws=false}={}){
 const calls=[],reads=[],mod={exports:{}}
 const invoice={id:'invoice-1',code:'FAC-2026/01',kind:'outgoing',status:'issued',issued_on:'2026-11-25',due_on:'2026-12-25',description:'Reforma',notes:'Aclaración del documento.',discount_percent:5,contacts:{name:'Nombre actual',tax_id:'ACTUAL'},customer_snapshot:{name:'Cliente al emitir',tax_id:'GUARDADO',address:'Dirección guardada'},quotes:{code:'PRE-2026/01'},original:null,invoice_lines:[{id:'l2',position:2,title:'Segunda partida',quantity:2,unit:'ud',unit_price:50,discount_percent:10,tax_percent:21},{id:'l1',position:1,title:'Primera partida',quantity:1,unit:'m²',unit_price:100,discount_percent:0,tax_percent:10}],payments:[{amount:20},{amount:30}],...record}
 const chain={select(columns){reads.push({columns});return chain},eq(column,value){reads.push({column,value});return chain},single:async()=>({data:missing?null:invoice,error:missing?{}:null})}
 new Function('require','module','exports',ts.transpileModule(fs.readFileSync('app/api/facturas/[id]/pdf/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>{
 if(name.includes('auth/session'))return {getPrivateSession:async()=>role?{role}:null}
 if(name.includes('supabase/server'))return {createClient:async()=>({from(table){reads.push({table});return chain}})}
 if(name.includes('invoice-pdf'))return {makeInvoicePDF:async input=>{calls.push(input);if(throws)throw new Error('render');return new Uint8Array([37,80,68,70])}}
 if(name.includes('document-number'))return {editableDocumentNumber:value=>value?.trim()||''}
 throw new Error(name)
 },mod,mod.exports)
 return {...mod.exports,calls,reads,run:()=>mod.exports.GET(new Request('http://localhost/api/facturas/invoice-1/pdf'),{params:Promise.resolve({id:'invoice-1'})})}
}
test('invoice export uses saved customer data, ordered lines, paid amount and source reference',async()=>{
 const h=harness(),response=await h.run()
 assert.equal(response.status,200)
 assert.equal(response.headers.get('content-type'),'application/pdf')
 assert.match(response.headers.get('content-disposition'),/^attachment; filename="Factura-/)
 assert.equal(response.headers.get('cache-control'),'private, no-store')
 assert.equal(h.calls[0].recipient.name,'Cliente al emitir')
 assert.equal(h.calls[0].recipient.taxId,'GUARDADO')
 assert.equal(h.calls[0].draft.lines[0].title,'Primera partida')
 assert.equal(h.calls[0].draft.discount,5)
 assert.equal(h.calls[0].paid,50)
 assert.equal(h.calls[0].draft.notes,'Aclaración del documento.')
 assert.equal(h.calls[0].quoteCode,'PRE-2026/01')
 assert.deepEqual(h.reads.filter(r=>r.table).map(r=>r.table),['invoices'])
 assert.ok(!h.reads[1].columns.includes('unit_cost'))
})
test('drafts, incoming invoices and credit notes retain their document kind',async()=>{
 for(const [kind,status] of [['outgoing','draft'],['incoming','issued'],['credit','issued']]){
  const h=harness({record:{kind,status,customer_snapshot:{},contacts:[{name:'Proveedor o cliente',email:'test@example.com'}]}})
  assert.equal((await h.run()).status,200)
  assert.equal(h.calls[0].kind,kind)
  assert.equal(h.calls[0].status,status)
  assert.equal(h.calls[0].recipient.name,'Proveedor o cliente')
 }
})
test('unauthorized users cannot read or generate invoice PDFs',async()=>{
 for(const role of [null,'Operario','Jefe de obra']){
  const h=harness({role});assert.equal((await h.run()).status,403);assert.equal(h.reads.length,0);assert.equal(h.calls.length,0)
 }
})
test('missing invoices, missing numbers and rendering failures return actionable HTTP errors',async()=>{
 assert.equal((await harness({missing:true}).run()).status,404)
 assert.equal((await harness({record:{code:''}}).run()).status,400)
 assert.equal((await harness({throws:true}).run()).status,500)
})
