import { getPrivateSession } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import { makeQuotePDF } from '@/lib/documents/quote-pdf'
import { editableDocumentNumber } from '@/features/admin/shared/utils/document-number'
import type { Quote, Line } from '@/features/admin/presupuestos/types'
import type { Lead } from '@/features/admin/crm/types'
export const runtime='nodejs'
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
 const session=await getPrivateSession()
 if(!session||session.role !== "Dirección")return new Response('Sin acceso',{status:403})
 try{
  const {id}=await params
  const db=await createClient()
  // Fetch just this document and its customer; never load the CRM to print one quote.
  const {data:q,error}=await db.from('quotes').select('id,code,title,status,version,lead_id,created_at,valid_until,terms,discount_percent,tax_percent,sections,quote_lines(id,position,chapter,title,quantity,unit,unit_price,discount_percent),leads(id,name,email,phone,contacts(tax_id,address))').eq('id',id).single()
  if(error||!q)return new Response('Presupuesto no encontrado',{status:404})
  const preview=new URL(request.url).searchParams.get('preview')==='1'
  const code=editableDocumentNumber(q.code)
  if(!code&&!preview)return new Response('Introduce y guarda el número de presupuesto antes de descargarlo.',{status:400})
  const customer=Array.isArray(q.leads)?q.leads[0]:q.leads

  const quote:Quote={id:q.id,code,title:q.title,status:q.status==='accepted'?'Aceptado':q.status==='draft'?'Borrador':q.status==='sent'?'Enviado':q.status,version:q.version,leadId:q.lead_id||"",notes:q.terms||"",discount:Number(q.discount_percent),tax:Number(q.tax_percent),sections:q.sections||[],lines:(q.quote_lines||[]).sort((a,b)=>a.position-b.position).map((l):Line=>({id:l.id,chapter:l.chapter||'',title:l.title,qty:Number(l.quantity),unit:l.unit,price:Number(l.unit_price),discount:Number(l.discount_percent||0),cost:0}))}
  const client:Lead={id:customer?.id||'',name:customer?.name||'Sin cliente asignado',email:customer?.email||'',phone:customer?.phone||'',service:'',message:'',status:'',owner:'',date:'',notes:[]}
  const contact=Array.isArray(customer?.contacts)?customer.contacts[0]:customer?.contacts
  const pdf=await makeQuotePDF(quote,client,{date:q.created_at,validUntil:q.valid_until||undefined,notes:q.terms||undefined,recipient:{taxId:contact?.tax_id||undefined,address:contact?.address||undefined}})
  return new Response(Buffer.from(pdf),{headers:{'Content-Type':'application/pdf','Content-Disposition':`${preview?'inline':'attachment'}; filename="Presupuesto-${(code||'sin-numero').replace(/[^A-Za-z0-9_-]/g,'-')}.pdf"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
 }catch{return new Response('No se ha podido generar el PDF. Inténtalo de nuevo.',{status:500})}
}
