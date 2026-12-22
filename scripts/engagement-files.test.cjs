const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
function harness({role='Dirección',badMetadata=false,rpcError=null}={}) {
 const events=[]
 let metadataExists=false
 const chain={select(){return chain},eq(){return chain},maybeSingle:async()=>({data:metadataExists?{id:"file1"}:null,error:null}),single:async()=>({data:{id:'e1',object_path:'e1/file.pdf',title:'Proyecto'},error:null}),insert:async record=>{events.push(['metadata',record]);metadataExists=!badMetadata;return {error:badMetadata?{message:'failure'}:null}}}
 const storage={upload:async(path,bytes)=>{events.push(['upload',path,bytes.length]);return {error:null}},remove:async paths=>{events.push(['cleanup',paths]);return {error:null}},createSignedUrl:async(path,seconds)=>{events.push(['signed',path,seconds]);return{data:{signedUrl:'https://example.invalid/private-link'},error:null}}}
 const mod={exports:{}}
 new Function('require','module','exports',ts.transpileModule(fs.readFileSync('features/admin/crm/files-actions.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>id==='node:crypto'?require('node:crypto'):id.includes('auth/session')?{getPrivateSession:async()=>role?{role}:null}:{createClient:async()=>({rpc:async(name,args)=>{events.push(['rpc',name,args]);return {data:rpcError?null:'client-docs',error:rpcError}},from:()=>chain,storage:{from:()=>storage}})},mod,mod.exports)
 return {...mod.exports,events}
}
function form(contents='%PDF-1.7\ntest',mime='application/pdf') { const f=new FormData();f.set('file',new File([contents],'file.pdf',{type:mime}));f.set('engagementId','e1');f.set('title','Presupuesto externo');f.set('author','Aparejador');f.set('date','2026-11-24');return f }
test('uploads a PDF into a private path linked to the engagement',async()=>{const h=harness();await h.uploadEngagementPDF(form());assert.equal(h.events[0][0],'upload');assert.match(h.events[0][1],/^e1\/.+\.pdf$/);assert.equal(h.events[1][1].engagement_id,'e1')})
test('rejects mislabeled PDFs before storage upload',async()=>{const h=harness();await assert.rejects(h.uploadEngagementPDF(form('not a PDF')),/PDF válido/);assert.equal(h.events.length,0)})
test('denies worker and unauthenticated access',async()=>{for(const role of [null,'Operario']){const h=harness({role});await assert.rejects(h.uploadEngagementPDF(form()),/permiso/);await assert.rejects(h.engagementPDFLink('file'),/permiso/)}})
test('cleans up an uploaded object if metadata cannot be saved',async()=>{const h=harness({badMetadata:true});await assert.rejects(h.uploadEngagementPDF(form()),/guardar/);assert.equal(h.events[2][0],'cleanup')})
test('download links expire after two minutes',async()=>{const h=harness();await h.engagementPDFLink('file');assert.deepEqual(h.events[0],['signed','e1/file.pdf',120])})

test('identical PDFs in one engagement do not consume a second stored copy',async()=>{
 const h=harness();await h.uploadEngagementPDF(form());await assert.rejects(h.uploadEngagementPDF(form()),/ya está adjunto/)
 assert.equal(h.events.filter(e=>e[0]==='upload').length,1)
})

test('client PDFs use an internal document folder without requiring a user-selected engagement',async()=>{
 const h=harness(),f=form();f.delete('engagementId');f.set('leadId','client-1')
 await h.uploadEngagementPDF(f)
 assert.deepEqual(h.events[0],['rpc','workspace_client_documents',{p_lead:'client-1'}])
 assert.match(h.events[1][1],/^client-docs\//)
 assert.equal(h.events[2][1].engagement_id,'client-docs')
})
test('missing client-document migration is explained before any upload',async()=>{
 const h=harness({rpcError:{code:'PGRST202'}}),f=form();f.delete('engagementId');f.set('leadId','client-1')
 await assert.rejects(h.uploadEngagementPDF(f),/202611240016/)
 assert.equal(h.events.some(e=>e[0]==='upload'),false)
})
