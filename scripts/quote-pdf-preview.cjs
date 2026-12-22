const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const original=require.extensions['.ts']
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename)
const {makeQuotePDF}=require('../lib/documents/quote-pdf.ts')
const {PDFDocument}=require('pdf-lib')
;(async()=>{
 const sections=[{id:'s1',title:'Preparación y demoliciones'},{id:'s2',title:'Albañilería y acabados'},{id:'s3',title:'Instalaciones y entrega'}]
 const quote={id:'test',code:'PRE-2026/014',title:'Reforma integral de vivienda · Santa Maria del Camí',status:'Borrador',version:1,leadId:'client',discount:3,tax:21,sections,lines:sections.flatMap((s,i)=>Array.from({length:8},(_,j)=>({id:`${i}-${j}`,chapter:s.id,title:j===0?'Preparación y protección de superficies existentes, retirada selectiva y gestión de residuos en punto autorizado.':`Trabajos de ${s.title.toLowerCase()}: suministro y ejecución de materiales y mano de obra según especificaciones del proyecto.`,qty:j+1,unit:j%2?'m²':'ud',price:45.5+j*10,cost:20,discount:j===2?5:0}))) }
 const bytes=await makeQuotePDF(quote,{id:'client',name:'Cliente de muestra',email:'cliente@example.com',phone:'600 000 000'})
 fs.mkdirSync('tmp/pdfs',{recursive:true});fs.writeFileSync('tmp/pdfs/presupuesto-preview.pdf',bytes)
 const doc=await PDFDocument.load(bytes)
 if(doc.getPageCount()<2)throw Error('Expected multipage budget')
 console.log(`PDF generated: ${doc.getPageCount()} pages; ${bytes.length} bytes`)
})().catch(e=>{console.error(e);process.exitCode=1})
