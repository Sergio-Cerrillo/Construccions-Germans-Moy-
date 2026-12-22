const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
function harness({role='Operario',error=null}={}){const calls=[],mod={exports:{}};const compiled=ts.transpileModule(fs.readFileSync('app/api/laboral/export/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',compiled)(id=>{
 if(id.includes('auth/session'))return {getPrivateSession:async()=>role?{role,userId:'self'}:null}
 if(id.includes('supabase/server'))return {createClient:async()=>({rpc:async(name,args)=>{calls.push({name,args});return {data:{employees:[{id:'own'}]},error}}})}
 if(id.includes('labor-xlsx'))return {makeLaborXLSX:()=>Buffer.from('PK')}
 if(id.includes('labor-pdf'))return {makeLaborPDF:async()=>Buffer.from('%PDF')}
 if(id.includes('laboral/export'))return {laborTables:()=>[],laborCSV:()=> 'CSV'}
 throw new Error(id)
},mod,mod.exports);return {...mod.exports,calls}}
const req=(extra='')=>new Request('http://localhost/api/laboral/export?from=2026-01-01&to=2026-01-31&'+extra)
test('anonymous export is denied before reading records',async()=>{const h=harness({role:null});assert.equal((await h.GET(req())).status,401);assert.equal(h.calls.length,0)})
test('workers cannot request audit exports',async()=>{const h=harness();assert.equal((await h.GET(req('kind=audit'))).status,403);assert.equal(h.calls.length,0)})
test('invalid formats are rejected and database failures never return an export',async()=>{const h=harness();assert.equal((await h.GET(req('format=html'))).status,400);assert.equal((await harness({error:{message:'denied'}}).GET(req())).status,400)})
test('exports record authorised returned employee IDs and prevent caching',async()=>{for(const format of ['csv','pdf','xlsx']){const h=harness();const response=await h.GET(req(`format=${format}&employee=foreign`));assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.deepEqual(h.calls[1].args.ids,['own']);assert.equal(h.calls[0].args.employee_filter,'foreign')}})
test('inspection export uses a specific grant and cannot export absence data',async()=>{const h=harness();assert.equal((await h.GET(req('grant=approved-grant&employee=target&kind=absences'))).status,403);assert.equal(h.calls[0].name,'labor_inspection');assert.equal(h.calls.length,1)})
