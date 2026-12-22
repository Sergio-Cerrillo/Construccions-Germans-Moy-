import type { Lead } from './types'
import type { Quote } from '../presupuestos/types'
import type { Job } from '../obras/types'
import type { ClientEngagement } from './engagement-types'
export const phases = ['Solicitudes', 'Visitas', 'Presupuestos', 'Trabajos pendientes', 'Obras activas', 'Finalizadas'] as const
export type Phase = typeof phases[number]
export type Engagement = { id:string; client:Lead; title:string; phase:Phase; quote?:Quote; quotes:Quote[]; job?:Job; engagement?:ClientEngagement }
export function pipeline(leads:Lead[],quotes:Quote[],jobs:Job[],engagements:ClientEngagement[]=[]):Engagement[] {
 return leads.flatMap(client => {
  const related=quotes.filter(q=>q.leadId===client.id)
  const groups=new Map<string,{title:string;quotes:Quote[];engagement?:ClientEngagement}>()
  engagements.filter(e=>e.leadId===client.id).forEach(e=>groups.set(e.id,{title:e.title,quotes:[],engagement:e}))
  related.forEach(q=>{const key=q.engagementId||q.id; const group=groups.get(key)||{title:q.title,quotes:[]}; group.quotes.push(q);groups.set(key,group)})
  jobs.filter(j=>j.leadId===client.id&&!groups.has(j.engagementId||j.quoteId)).forEach(j=>groups.set(j.engagementId||j.quoteId||j.id,{title:j.title,quotes:[]}))
  const rows:Engagement[]=Array.from(groups,([id,group])=>{
   const job=jobs.find(j=>j.leadId===client.id&&(j.engagementId===id||group.quotes.some(q=>q.id===j.quoteId)||j.quoteId===id||j.id===id))
   const phase:Phase=job ? job.status==='Entregada'?'Finalizadas': ['En curso','Pausada'].includes(job.status)?'Obras activas':'Trabajos pendientes' :group.quotes.some(q=>q.status==='Aceptado')?'Trabajos pendientes':'Presupuestos'
   return {id,client,title:group.title,phase,quote:group.quotes[0],quotes:group.quotes,job,engagement:group.engagement}
  })
  return rows.length?rows:[{id:client.id,client,title:client.service,quotes:[],phase:client.status==='Visita'?'Visitas':client.status==='Ganada'||client.status==='Presupuesto aceptado'?'Trabajos pendientes':client.status==='Presupuesto'?'Presupuestos':'Solicitudes'} as Engagement]
 })
}
