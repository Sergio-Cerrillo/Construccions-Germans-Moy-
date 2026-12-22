import type {Employee,LaborData,LaborRequest,Shift} from './types'
export const pendingStates=['pending','review','documentation']
export function employeeState(e:Employee,data:LaborData){
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:e.live.timezone}).format(new Date(data.server_now))
 const leave=data.requests.find(r=>r.employee_id===e.id&&r.absence&&r.absence.starts_on<=day&&r.absence.ends_on>=day&&['approved','communicated'].includes(r.status))
 if(!e.active)return {label:'Inactivo',tone:'muted'}
 if(e.open_shift)return e.open_shift.break_open?{label:'En descanso',tone:'amber'}:{label:'Trabajando',tone:'green'}
 if(leave)return {label:leave.kind==='holiday'?'De vacaciones':leave.absence?.starts_at?'Ausencia parcial':'Ausencia confirmada',tone:'blue'}
 return e.live.worked>0?{label:'Jornada finalizada',tone:'muted'}:{label:'Sin iniciar',tone:'muted'}
}
export function requestPeriod(r:LaborRequest){if(r.absence){const a=r.absence;const fmt=(v:string)=>new Date(v+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'short'});return a.starts_on===a.ends_on?fmt(a.starts_on):`${fmt(a.starts_on)} – ${fmt(a.ends_on)}`}return r.payload.start?new Date(r.payload.start).toLocaleDateString('es-ES',{day:'numeric',month:'short'}):'Revisión de autorización'}
export function monthRange(anchor:string){const d=new Date(anchor+'T12:00:00');d.setDate(1);const from=d.toLocaleDateString('sv-SE');d.setMonth(d.getMonth()+1,0);return {from,to:d.toLocaleDateString('sv-SE')}}
export function weekRange(anchor:string){const d=new Date(anchor+'T12:00:00');d.setDate(d.getDate()-(d.getDay()+6)%7);const from=d.toLocaleDateString('sv-SE');d.setDate(d.getDate()+6);return {from,to:d.toLocaleDateString('sv-SE')}}
export function balances(data:LaborData,id:string,year:number){const entries=data.ledger.filter(v=>v.employee_id===id&&Number(v.period)===year),requests=data.requests.filter(r=>r.employee_id===id&&r.kind==='holiday'&&Number(r.absence?.starts_on.slice(0,4))===year);return {available:entries.reduce((n,v)=>n+Number(v.amount),0),pending:requests.filter(r=>pendingStates.includes(r.status)).reduce((n,r)=>n+Number(r.absence?.units||0),0),booked:requests.filter(r=>r.status==='approved').reduce((n,r)=>n+Number(r.absence?.units||0),0)}}

export function shiftOnDay(s:Shift,day:string){
 const local=(v:string)=>new Intl.DateTimeFormat('sv-SE',{timeZone:s.timezone}).format(new Date(v));
 const corrections=s.corrections.filter(c=>!c.break_id&&c.corrected_start).sort((a,b)=>a.created_at.localeCompare(b.created_at));
 const latest=corrections[corrections.length-1];
 return [[s.starts_at,s.ends_at],[latest?.corrected_start,latest?.corrected_end]].some(([start,end])=>start&&local(start)<=day&&(!end||local(end)>=day));
}
