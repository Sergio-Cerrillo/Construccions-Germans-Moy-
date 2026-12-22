const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
function renderClock(open,closed=null){const mod={exports:{}},now='2026-06-03T12:00:00.000Z';const live={day:'2026-06-03',worked:300,expected:480,breaks:30,justified:0,timezone:'Europe/Madrid',issues:[]};const employee={id:'own',name:'Empleado de prueba',active:true,last_event:'last',live,open_shift:open,closed_shift:closed};const source=ts.transpileModule(fs.readFileSync('features/admin/laboral/view.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;new Function('require','module','exports',source)(id=>{
 if(id==='react'||id==='react/jsx-runtime')return require(id)
 if(id==='@/components/ui/toast')return {toast:{}}
 if(id==='./provider')return {today:()=>now.slice(0,10),useLabor:()=>({data:{server_now:now,requests:[],schedules:[]},busy:false})}
 if(id==='./types')return {duration:n=>`${n} min`,kinds:{},statuses:{}}
 if(id.includes('ui/panel'))return {Panel:({title,children})=>React.createElement('section',null,React.createElement('h2',null,title),children)}
 if(id==='@/features/admin/shared/ui/loading-logo')return {LoadingLogo:()=>null}
 if(id.includes('ui/table'))return {Table:()=>null}
 if(id.includes('private-people'))return {PrivatePeople:()=>null}
 if(id==='./admin-view')return {AdminWorkforceView:()=>null}
 if(id==='./forms')return {RequestForm:()=>null,ConfigForm:()=>null}
 if(id==='./support')return {LaborSupportPanel:()=>null,PermissionSelector:()=>null}
 if(id==='./actions')return {}
 throw new Error(id)
},mod,mod.exports);return renderToStaticMarkup(React.createElement(mod.exports.ClockPanel,{employee,onEdit:()=>{}}))}
test('a persisted working session only offers pause and exit after rendering again',()=>{for(let n=0;n<2;n++){const html=renderClock({starts_at:new Date().toISOString(),break_open:false});assert.match(html,/Iniciar descanso/);assert.match(html,/Fichar salida/);assert.doesNotMatch(html,/Fichar entrada/);assert.match(html,/role="timer"/)}})
test('a break offers return and exit, and a closed shift only offers edit',()=>{const paused=renderClock({starts_at:new Date().toISOString(),break_open:true});assert.match(paused,/Finalizar descanso/);assert.match(paused,/Fichar salida/);assert.doesNotMatch(paused,/Iniciar descanso/);const closed=renderClock(null,{id:'shift',missing_out:false});assert.match(closed,/Jornada finalizada/);assert.match(closed,/Editar/);assert.doesNotMatch(closed,/Fichar entrada/);assert.match(renderClock(null,{id:'shift',missing_out:true}),/No ha fichado salida/);assert.match(renderClock(null),/Fichar entrada/)})

 test('legacy absence shortcuts open the persisted requests screen',()=>{
 const calls=[],mod={exports:{}};
 const source=ts.transpileModule(fs.readFileSync('features/admin/shared/hooks/use-actions.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',source)(id=>{
 if(id.includes('admin-context'))return {useAdmin:()=>({state:{jobs:[]},role:'Operario',nav:(...args)=>calls.push(args),dispatch:()=>assert.fail('must persist through the workforce form'),edit:()=>assert.fail('must not open the demo form')}),selectedOptions:()=>[]};
 if(id.includes('state/model'))return {canSeeJob:()=>true};
 throw new Error(id);
 },mod,mod.exports);
 mod.exports.useActions().absence();assert.deepEqual(calls,[['Personal','Mis solicitudes']]);
 });
