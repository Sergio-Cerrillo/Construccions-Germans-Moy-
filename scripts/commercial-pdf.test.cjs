const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename)
const {PDFDocument}=require('pdf-lib')
const {makeQuotePDF}=require('../lib/documents/quote-pdf.ts')
const {makeInvoicePDF}=require('../lib/documents/invoice-pdf.ts')
const {draftFromQuote,invoiceDraftTotals}=require('../features/admin/facturacion/draft.ts')
const {quoteTotals}=require('../features/admin/shared/state/model.ts')
const shared=require('../lib/documents/commercial-pdf.ts')
const client={id:'c1',name:'Àngel Núñez',email:'cliente@example.com',phone:'600 000 000'}
const quote={id:'q1',leadId:'c1',code:'PRE-2026/01',title:'Reforma de cocina',status:'Borrador',version:1,discount:3,tax:21,sections:[{id:'s1',title:'Trabajos previstos'}],lines:Array.from({length:3},(_,i)=>({id:`l${i}`,chapter:'s1',title:'Suministro y colocación de revestimiento cerámico, con preparación del soporte y rejuntado.',qty:2,unit:'m²',price:150,cost:50,discount:5}))}
const draft={...draftFromQuote(quote,'2026-11-25'),code:'FAC-2026/01',description:'Reforma de cocina'}
test('ordinary quotes and invoices fit one A4 page and retain document identity',async()=>{
 for(const [bytes,label] of [[await makeQuotePDF(quote,client),'Presupuesto'],[await makeInvoicePDF({draft,recipient:client,status:'issued',kind:'outgoing',paid:0}),'Factura']]){
  const pdf=await PDFDocument.load(bytes)
  assert.equal(pdf.getPageCount(),1)
  assert.match(pdf.getTitle().toUpperCase(),new RegExp(label.toUpperCase()))
  assert.deepEqual(pdf.getPage(0).getSize(),{width:595.28,height:841.89})
 }
})
test('long descriptions and notes paginate without losing the PDF structure',async()=>{
 const long={...quote,title:'Reforma integral de vivienda y renovación de instalaciones',lines:[{...quote.lines[0],title:'Descripción muy extensa de los trabajos. '.repeat(250)}]}
 const pdf=await PDFDocument.load(await makeQuotePDF(long,client,{notes:'Observaciones del proyecto. '.repeat(150)}))
 assert.ok(pdf.getPageCount()>3)
 for(const page of pdf.getPages())assert.equal(page.getWidth(),595.28)
})
test('shared documents preserve calculator totals, mixed VAT, discounts and credit signs',async()=>{
 const original=shared.renderCommercialPDF
 shared.renderCommercialPDF=async document=>document
 try{
  const budget=await makeQuotePDF(quote,client)
  assert.equal(budget.total,quoteTotals(quote).total)
  assert.equal(budget.recipientLabel,'')
  assert.equal(budget.metadata.some(row=>row.label==='Versión'),false)
  assert.equal(budget.status,undefined)
  const noted=await makeQuotePDF({...quote,notes:'Retirada de residuos incluida.'},client)
  assert.deepEqual(noted.notes,['Retirada de residuos incluida.'])
  assert.equal(budget.summary.find(row=>row.label==='Base imponible').amount,quoteTotals(quote).base)
  assert.equal('cost' in budget.sections[0].rows[0],false)
  const mixed={...draft,lines:draft.lines.map((line,i)=>({...line,tax:i===0?10:21}))}
  const invoice=await makeInvoicePDF({draft:mixed,recipient:client,status:'draft',kind:'outgoing',paid:0})
  assert.equal(invoice.total,invoiceDraftTotals(mixed).total)
  assert.equal(invoice.summary.filter(row=>row.label.startsWith('IVA')).length,2)
  assert.equal(invoice.status,undefined)
  assert.ok(!JSON.stringify(invoice).includes('borrador'))
  assert.deepEqual(invoice.notes,[])
  const withNotes=await makeInvoicePDF({draft:{...mixed,notes:'Pago mediante transferencia.'},recipient:client,status:'issued',kind:'outgoing',paid:50})
  assert.deepEqual(withNotes.notes,['Pago mediante transferencia.'])
  assert.equal(withNotes.status,undefined)
  assert.equal((await makeInvoicePDF({draft:{...mixed,notes:'   '},recipient:client,status:'issued',kind:'outgoing',paid:50})).notes.length,0)
  const credit=await makeInvoicePDF({draft:mixed,recipient:client,status:'issued',kind:'credit',paid:0})
  assert.equal(credit.total,-invoiceDraftTotals(mixed).total)
  assert.ok(credit.sections[0].rows.every(row=>row.amount<0))
 }finally{shared.renderCommercialPDF=original}
})
