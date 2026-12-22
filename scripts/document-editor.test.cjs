const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript')
const resolve=Module._resolveFilename
Module._resolveFilename=function(request,...args){return resolve.call(this,request.startsWith('@/')?path.join(process.cwd(),request.slice(2)):request,...args)}
for(const extension of ['.ts','.tsx'])require.extensions[extension]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename)
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const {AdminContext}=require('../features/admin/shared/state/admin-context.tsx')
const {emptyState}=require('../features/admin/shared/state/empty-state.ts')
const {QuotesView}=require('../features/admin/presupuestos/view.tsx')
const {QuoteDetail}=require('../features/admin/presupuestos/quote-detail.tsx')
const {InvoiceList}=require('../features/admin/facturacion/invoice-list.tsx')
const {InvoiceEditor}=require('../features/admin/facturacion/invoice-editor.tsx')
const {clientStates,clientStatus}=require('../features/admin/crm/client-tools.ts')
Module._resolveFilename=resolve
const quote={id:'q1',leadId:'c1',title:'Cocina',code:'PRE-1',version:1,status:'Borrador',discount:0,tax:21,sections:[{id:'general',title:'Trabajos'}],lines:[{id:'l1',chapter:'general',title:'Pavimento',qty:1,unit:'ud',price:100,cost:50,discount:0}]}
const draft={id:'i1',leadId:'c1',code:'FAC-1',jobId:'',description:'Cocina',date:'2026-11-25',due:'2026-12-25',discount:0,notes:'Observación editable',lines:[{id:'il1',title:'Pavimento',qty:1,unit:'ud',price:100,discount:0,tax:21}]}
function render(component,status='draft'){
 const state=emptyState();state.quotes=[quote];state.leads=[{id:'c1',name:'Cliente',notes:[]}];state.invoices=[{id:'i1',leadId:'c1',type:'Emitida',status,paid:status==='issued'?50:0,total:121,draft}]
 const context={state,role:'Dirección',search:'',jobFilter:'',personFilter:'',statusFilter:'',nav(){},openQuote(){},openInvoice(){},edit(){},print(){},dispatch:()=>true}
 return renderToStaticMarkup(React.createElement(AdminContext.Provider,{value:context},component))
}
test('both documents use the same accessible modal and external save button association',()=>{
 const documents=[render(React.createElement(QuoteDetail,{quote,resetSelection(){}})),render(React.createElement(InvoiceEditor,{invoiceId:'i1',close(){}}))]
 for(const html of documents){
  assert.match(html,/<dialog[^>]*class="document-editor"/)
  assert.match(html,/aria-labelledby=/)
  const id=html.match(/<form id="([^"]+)"/)[1]
  assert.ok(html.includes(`form="${id}"`))
  for(const label of ['Datos del documento','Partidas','Observaciones','Resumen','Guardar cambios'])assert.ok(html.includes(label),label)
 }
 assert.match(documents[0],/Modificar presupuesto/)
 assert.match(documents[1],/Modificar factura/)
})
test('paid invoices keep observations in the editor with financial fields locked',()=>{
 const html=render(React.createElement(InvoiceEditor,{invoiceId:'i1',close(){}}),'issued')
 assert.match(html,/<fieldset disabled=""/)
 assert.match(html,/Los datos económicos están protegidos/)
 assert.match(html,/Observación editable/)
 assert.ok(html.indexOf('</fieldset>')<html.indexOf('Observaciones de la factura'))
})

test('the general discount is a single editable control in each document summary',()=>{
 for(const component of [React.createElement(QuoteDetail,{quote,resetSelection(){}}),React.createElement(InvoiceEditor,{invoiceId:'i1',close(){}})]){
  const html=render(component)
  const control='aria-label="Descuento general (%)"'
  assert.equal(html.split(control).length-1,1)
  assert.ok(html.indexOf(control)>html.indexOf('<h3>Resumen</h3>'))
  assert.match(html,/document-editor-summary-grid/)
 }
 const locked=render(React.createElement(InvoiceEditor,{invoiceId:'i1',close(){}}),'issued')
 const input=locked.split('<input').find(fragment=>fragment.startsWith(' aria-label="Descuento general (%)"'))?.split('>')[0]
 assert.ok(input?.includes('disabled=""'))
})
test('legacy uncontacted clients remain visible under follow-up without a separate state',()=>{
 assert.deepEqual(clientStates,['En seguimiento','Cliente','Archivado'])
 for(const state of ['Nueva','Pendiente de contactar','En seguimiento','Visita'])assert.equal(clientStatus(state),'En seguimiento')
 assert.equal(clientStatus('Ganada'),'Cliente')
 assert.equal(clientStatus('Archivada'),'Archivado')
})

test('the quote list exposes PDF preview, edit and delete for assigned quotes',()=>{
 const html=render(React.createElement(QuotesView))
 assert.match(html,/Presupuestos guardados/)
 assert.match(html,/<button[^>]+aria-label="Previsualizar presupuesto PRE-1 · Cocina"[^>]+aria-haspopup="dialog"/)
 assert.doesNotMatch(html,/target="_blank"/)
 assert.match(html,/aria-label="Editar presupuesto PRE-1 · Cocina"/)
 assert.match(html,/aria-label="Eliminar presupuesto PRE-1 · Cocina"/)
})

test('administration can request deletion of paid and void sales invoices only',()=>{
 const sale={...draft,type:'Emitida',status:'issued',code:'778899',paid:1161.60,total:1161.60}
 const invoices=[sale,{...sale,id:'i2',status:'void',code:'30',paid:0},{...sale,id:'i3',type:'Recibida',code:'31'}]
 const html=render(React.createElement(InvoiceList,{invoices}))
 for(const code of ['778899','30'])assert.ok(html.includes('aria-label="Eliminar factura '+code+'"'))
 assert.doesNotMatch(html,/Eliminar factura 31/)
})
