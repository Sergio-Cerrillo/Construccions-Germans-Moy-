import type { Command, Module } from './model'
export const CRM_RESOURCES = ['clients','quotes','jobs','owners','engagements','files','invoices','events','expenses'] as const
export type CRMResource = typeof CRM_RESOURCES[number]
export const RESOURCE_KEYS = {
 clients:['leads'], quotes:['quotes'], jobs:['jobs'], owners:['owners'], engagements:['engagements'], files:['engagementFiles'], invoices:['invoices'], events:['events'], expenses:['expenses'],
} as const
export function resourcesForCommand(command:Command):CRMResource[] {
 switch(command.type) {
  case 'client.update':return ['clients']
  case 'event.save':case 'event.delete':return ['events','clients']
  case 'quote.assign':return ['quotes','clients']
  case 'invoice.notes':return ['invoices']
  case 'invoice.delete':case 'invoice.issue':case 'invoice.discard':case 'invoice.pay':return ['invoices','clients']
  case 'lead.delete':return ['clients','engagements','events']
  case 'quote.delete':return ['quotes']
  case 'lead.create': case 'lead.update':return ['clients']
  case 'engagement.create':return ['engagements']
  case 'quote.create':return ['quotes','engagements','clients']
  case 'quote.save': case 'quote.accept': case 'quote.number':return ['quotes','clients']
  case 'job.delete':return ['jobs','events','invoices']
  case 'job.create':return ['jobs']
  case 'job.link':return command.kind==='expense'?['expenses']:command.kind==='legacy-expense'?['invoices']:['jobs']
  case 'job.convert':return ['jobs']
  case 'job.archive': case 'job.progress': case 'job.entry': case 'job.assign': case 'task.toggle':return ['jobs']
  case 'invoice.save':return ['invoices','clients']
  default:return [...CRM_RESOURCES]
 }
}
export function resourcesForModule(module:Module):CRMResource[] {
 switch(module) {
  case 'CRM y clientes':return ['clients','quotes','jobs','engagements','files','owners','invoices','events']
  case 'Presupuestos':return ['clients','quotes','jobs','engagements','invoices']
  case 'Agenda':return ['clients','jobs','events']
  case 'Obras':return ['clients','quotes','jobs','invoices','events','expenses']
  case 'Compras':return ['jobs','invoices','expenses']
  case 'Facturación':return ['clients','quotes','jobs','invoices']
  case 'Personal':case 'Ajustes':return []
  default:return ['clients','quotes','jobs','invoices','engagements','events']
 }
}
// A short memory cache prevents repeated navigation from downloading unchanged records.
export const CRM_CACHE_TTL = 5 * 60 * 1000

export function resourcesForLocation(slug:string|null):CRMResource[] {
 const modules:Record<string,Module>={inicio:'Inicio',crm:'CRM y clientes',presupuestos:'Presupuestos',obras:'Obras',compras:'Compras',gastos:'Compras',facturacion:'Facturación',personal:'Personal',ajustes:'Ajustes',informes:'Informes',agenda:'Agenda'}
 return resourcesForModule(modules[slug||'inicio'] || 'Inicio')
}

export function staleResources(resources:CRMResource[],loadedAt:Partial<Record<CRMResource,number>>,now:number,force=false):CRMResource[] {
 return [...new Set(resources)].filter(r=>force||!loadedAt[r]||now-loadedAt[r]!>=CRM_CACHE_TTL)
}
