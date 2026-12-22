const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
function harness({role='Dirección',client=null,code='NEW-1'}={}) {
 const mod={exports:{}},calls=[]
 const quote={id:'q1',code,title:'Cocina',status:'draft',version:1,lead_id:client?.id||null,discount_percent:0,tax_percent:21,sections:[],quote_lines:[],leads:client}
 const chain={select(){return chain},eq(){return chain},single:async()=>({data:quote,error:null})}
 new Function('require','module','exports',ts.transpileModule(fs.readFileSync('app/api/presupuestos/[id]/pdf/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>{
 if(name.includes('auth/session'))return {getPrivateSession:async()=>role?{role}:null}
 if(name.includes('supabase/server'))return {createClient:async()=>({from:()=>chain})}
 if(name.includes('quote-pdf'))return {makeQuotePDF:async(q,c)=>{calls.push({q,c});return new Uint8Array([37,80,68,70])}}
 if(name.includes('document-number'))return {editableDocumentNumber:v=>v}
 throw new Error(name)
 },mod,mod.exports)
 return {...mod.exports,calls}
}
test('unassigned saved quotes can be downloaded as PDF',async()=>{
 const h=harness(),response=await h.GET(new Request('http://localhost/api/presupuestos/q1/pdf'),{params:Promise.resolve({id:'q1'})})
 assert.equal(response.status,200)
 assert.equal(response.headers.get('content-type'),'application/pdf')
 assert.match(response.headers.get('content-disposition'),/^attachment;/)
 assert.equal(h.calls[0].c.name,'Sin cliente asignado')
 assert.equal(h.calls[0].q.leadId,'')
})
test('assigned quotes retain their customer when exported',async()=>{
 const h=harness({client:{id:'c1',name:'Marta',email:'marta@test.invalid'}})
 const response=await h.GET(new Request('http://localhost/api/presupuestos/q1/pdf'),{params:Promise.resolve({id:'q1'})})
 assert.equal(response.status,200)
 assert.equal(h.calls[0].c.name,'Marta')
})
test('PDF export remains restricted to administrators',async()=>{
 for(const role of [null,'Operario']){
 const h=harness({role}),response=await h.GET(new Request('http://localhost/api/presupuestos/q1/pdf'),{params:Promise.resolve({id:'q1'})})
 assert.equal(response.status,403)
 assert.equal(h.calls.length,0)
 }
})

test('preview opens the saved PDF inline even for legacy quotes without a number',async()=>{
 const h=harness({code:''}),context={params:Promise.resolve({id:'q1'})}
 const response=await h.GET(new Request('http://localhost/api/presupuestos/q1/pdf?preview=1'),context)
 assert.equal(response.status,200)
 assert.match(response.headers.get('content-disposition'),/^inline;/)
 assert.equal(h.calls[0].q.code,'')
 const download=await h.GET(new Request('http://localhost/api/presupuestos/q1/pdf'),context)
 assert.equal(download.status,400)
})
