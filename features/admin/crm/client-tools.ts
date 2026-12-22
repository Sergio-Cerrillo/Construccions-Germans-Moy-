import type { AdminContextValue } from '../shared/state/admin-context'
import { localDate,localDateTime } from '../agenda/calendar'
import type { CalendarEvent } from '../agenda/types'
export const clientStates=['En seguimiento','Cliente','Archivado']
export function clientStatus(status:string) {
 if(['Presupuesto aceptado','Ganada','Cliente'].includes(status))return 'Cliente'
 if(['Archivada','Archivado','lost'].includes(status))return 'Archivado'
 return 'En seguimiento'
}
export function newClient(a:AdminContextValue) {
 a.edit({title:'Nuevo cliente',description:'Guarda sus datos. Podrás añadir presupuestos, documentos y citas desde su ficha.',fields:[{name:'name',label:'Nombre del cliente'},{name:'email',label:'Correo',type:'email',required:false},{name:'phone',label:'Teléfono',required:false},{name:'message',label:'Observación inicial',type:'textarea',required:false}],onSubmit:v=>a.dispatch({type:'lead.create',name:v.name,email:v.email,phone:v.phone,service:'',message:v.message})})
}
export function editAppointment(a:AdminContextValue,{leadId='',jobId='',date=localDate(new Date()),event}:{leadId?:string;jobId?:string;date?:string;event?:CalendarEvent}={}) {
 a.edit({title:event?'Editar evento':'Nuevo evento',description:'El cliente es opcional. Puedes anotar una visita, llamada o recordatorio.',fields:[{name:'title',label:'Título',value:event?.title||''},{name:'kind',label:'Tipo',value:event?.kind||'Visita',options:['Visita','Llamada','Recordatorio'].map(v=>({value:v,label:v}))},{name:'leadId',label:'Cliente (opcional)',value:event?.leadId||leadId,required:false,options:[{value:'',label:'Sin cliente'},...a.state.leads.map(l=>({value:l.id,label:l.name}))]},{name:'jobId',label:'Obra (opcional)',value:event?.jobId||jobId,required:false,options:[{value:'',label:'Sin obra'},...a.state.jobs.filter(j=>!j.archived||j.id===event?.jobId).map(j=>({value:j.id,label:j.title}))]},{name:'employeeId',label:'Empleado (opcional)',value:event?.employeeId||'',required:false,options:[{value:'',label:'Sin empleado'},...a.employees.filter(e=>e.active||e.id===event?.employeeId).map(e=>({value:e.id,label:e.name}))]},{name:'start',label:'Inicio',type:'datetime-local',value:event?localDateTime(event.start):`${date}T09:00`},{name:'end',label:'Fin',type:'datetime-local',value:event?localDateTime(event.end):`${date}T10:00`},{name:'location',label:'Ubicación',value:event?.location||'',required:false},{name:'notes',label:'Observaciones',type:'textarea',value:event?.notes||'',required:false}],onSubmit:v=>{
 if(new Date(v.end)<=new Date(v.start))throw new Error('El fin debe ser posterior al inicio.')
 return a.dispatch({type:'event.save',event:{id:event?.id||'',title:v.title,kind:v.kind,leadId:v.leadId||undefined,start:new Date(v.start).toISOString(),end:new Date(v.end).toISOString(),location:v.location,notes:v.notes,jobId:v.jobId||'',employeeId:v.employeeId||'',resource:event?.resource||''}})
 }})
}
