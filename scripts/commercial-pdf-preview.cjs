const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename)
const { makeQuotePDF } = require('../lib/documents/quote-pdf.ts')
const { makeInvoicePDF } = require('../lib/documents/invoice-pdf.ts')
const { draftFromQuote } = require('../features/admin/facturacion/draft.ts')
const { PDFDocument } = require('pdf-lib')
async function main() {
 fs.mkdirSync('output/pdf', { recursive: true }); fs.mkdirSync('tmp/pdfs/commercial', { recursive: true })
 const client = { id:'sample', name:'Cliente de muestra', email:'cliente@example.com', phone:'600 000 000' }
 const quote = {id:'sample', code:'PRE-2026/028', title:'Reforma de cocina · Santa Maria del Camí', status:'Aceptado', version:1, leadId:'sample', discount:3, tax:21, sections:[{id:'general',title:'Trabajos previstos'}], lines:[
 {id:'one',chapter:'general',title:'Protección de la vivienda, desmontaje de mobiliario existente y retirada selectiva de residuos.',qty:1,unit:'ud',price:485,cost:200,discount:0},
 {id:'two',chapter:'general',title:'Suministro y colocación de revestimiento cerámico, con preparación del soporte y rejuntado.',qty:18,unit:'m²',price:60,cost:20,discount:5},
 {id:'three',chapter:'general',title:'Adaptación de las instalaciones de fontanería y electricidad. Pruebas y puesta en servicio.',qty:1,unit:'ud',price:795,cost:300,discount:0}]}
 const recipient = {...client,taxId:'00000000T',address:'Dirección de muestra · 07320 Santa Maria del Camí'}
 const invoice = {...draftFromQuote(quote,'2026-11-25'), code:'FAC-2026/028',due:'2026-12-25'}
 const outputs = [
 ['output/pdf/presupuesto-muestra.pdf',await makeQuotePDF(quote,client,{date:'2026-11-25',recipient,notes:'Documento de muestra para revisar el diseño.'})],
 ['output/pdf/factura-muestra.pdf',await makeInvoicePDF({draft:invoice,recipient,status:'issued',kind:'outgoing',paid:500,quoteCode:quote.code})],
 ]
 const longQuote={...quote,code:'PRE-REFERENCIA-LARGA-2026-028-PRUEBA-DE-DOCUMENTO',title:'Reforma integral de vivienda y adaptación de espacios interiores con acabados personalizados en Santa Maria del Camí',status:'Borrador',sections:[{id:'s1',title:'Preparación y demoliciones'},{id:'s2',title:'Albañilería y acabados'},{id:'s3',title:'Instalaciones y entrega'}]}
 longQuote.lines=longQuote.sections.flatMap((s,i)=>Array.from({length:9},(_,j)=>({...quote.lines[j%3],id:`${i}-${j}`,chapter:s.id,title:j===0?'Descripción extensa de trabajos y materiales. '.repeat(60):quote.lines[j%3].title})))
 outputs.push(['tmp/pdfs/commercial/presupuesto-largo.pdf',await makeQuotePDF(longQuote,client,{date:'2026-11-25',recipient})])
 const longInvoice={...draftFromQuote(longQuote,'2026-11-25'),code:'FAC-REFERENCIA-LARGA-2026-028-PRUEBA-DE-DOCUMENTO',lines:draftFromQuote(longQuote,'2026-11-25').lines.map((row,i)=>({...row,tax:i%2?10:21}))}
 outputs.push(['tmp/pdfs/commercial/factura-larga.pdf',await makeInvoicePDF({draft:longInvoice,recipient,status:'draft',kind:'outgoing',paid:0,quoteCode:longQuote.code})])
 for(const [filename,bytes] of outputs){fs.writeFileSync(filename,bytes);const doc=await PDFDocument.load(bytes);console.log(`${filename}: ${doc.getPageCount()} páginas`)}
}
main().catch(error=>{console.error(error);process.exitCode=1})
