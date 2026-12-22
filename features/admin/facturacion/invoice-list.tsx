"use client"
import { invoicePaymentStatus,isPendingInvoice } from './payment-status'
import { Download,PencilLine,CircleCheck,FileCheck2,Archive,Trash2 } from 'lucide-react'
import { DocumentAction } from '../shared/ui/document-action'
import type { Invoice } from './types'
import { useActions } from '../shared/hooks/use-actions'
import { invoiceBalance,invoiceTotal,euro,dateES } from '../shared/state/model'
import { documentNumber } from '../shared/utils/document-number'
import { Badge } from '../shared/ui/badge'
export function InvoiceList({invoices}:{invoices:Invoice[]}) {
 const a=useActions()
 function confirmDelete(invoice: Invoice) {
   const number = documentNumber(invoice.code)
   const confirmTest = invoice.status === 'issued' || invoice.paid > 0
   const phrase = `PRUEBA ${number}`
   a.edit({
     title: confirmTest ? 'Eliminar factura de prueba' : 'Eliminar factura',
     description: `Se eliminará definitivamente la factura ${number} · ${invoice.description} (${euro(invoiceTotal(invoice))}) y sus partidas. ${invoice.paid > 0 ? `También se eliminarán los cobros registrados por ${euro(invoice.paid)}. ` : ''}El cliente y el presupuesto se conservarán. Esta acción no se puede deshacer.`,
     fields: confirmTest ? [{ name: 'confirmation', label: `Solo para datos de prueba. Escribe ${phrase} para confirmar`, required: true }] : [],
     destructive: true,
     submit: invoice.paid > 0 ? 'Eliminar factura y cobros' : 'Eliminar factura',
     onSubmit: values => {
       const confirmation = values.confirmation?.trim() || ''
       if (confirmTest && confirmation !== phrase) throw new Error(`Escribe exactamente ${phrase}.`)
       if (!invoice.updatedAt) throw new Error('Actualiza la lista de facturas antes de continuar.')
       return a.dispatch({ type: 'invoice.delete', id: invoice.id, updatedAt: invoice.updatedAt, paid: Number(invoice.paid.toFixed(2)), confirmation })
     },
   })
 }
 return <div className="client-documents">{invoices.map(i=><article className="client-document" key={i.id}>
 <div><strong>{documentNumber(i.code)} · {i.description}</strong><small>{i.type==='Recibida'?i.supplierName:a.state.leads.find(l=>l.id===i.leadId)?.name} · {dateES(i.date)}</small><small>{i.status==='void'?'Factura anulada':i.type==='Rectificativa'?'Rectificativa':`Pendiente: ${euro(invoiceBalance(i))}`} · Vence {dateES(i.due)}</small></div>
 <Badge>{i.status==="draft"?"Borrador":invoicePaymentStatus(i)}</Badge><strong>{euro(invoiceTotal(i))}</strong>
 <div className="client-document-actions document-actions" role="group" aria-label={`Acciones de la factura ${documentNumber(i.code)}`}>
 <DocumentAction label="Modificar" icon={PencilLine} onClick={()=>a.openInvoice(i.jobId||undefined,i.id)}/>

 {i.status==='draft' && i.type!=='Rectificativa' && <>
  <DocumentAction label={i.type==='Recibida'?'Confirmar gasto':'Confirmar factura'} icon={FileCheck2} onClick={()=>a.edit({
    title:i.type==='Recibida'?'Confirmar gasto':'Confirmar factura',
    description:'Tras confirmar el documento, sus partidas e importes quedarán bloqueados.',
    fields:[],submit:'Confirmar',onSubmit:()=>a.dispatch({type:'invoice.issue',id:i.id}),
  })}/>
  <DocumentAction label="Descartar borrador" icon={Archive} onClick={()=>a.edit({
    title:'Descartar borrador',description:'El borrador quedará en el historial como anulado.',
    fields:[],submit:'Descartar borrador',onSubmit:()=>a.dispatch({type:'invoice.discard',id:i.id}),
  })}/>
 </>}
 <DocumentAction label="Descargar PDF" icon={Download} href={`/api/facturas/${i.id}/pdf`} ariaLabel={`Descargar PDF de factura ${documentNumber(i.code)}`}/>
 {isPendingInvoice(i)&&<DocumentAction label={i.type==='Recibida'?'Registrar pago':'Registrar cobro'} icon={CircleCheck} emphasis  onClick={()=>{const key=crypto.randomUUID();a.edit({title:i.type==='Recibida'?'Registrar pago':'Registrar cobro',description:`Anota un movimiento ya realizado. Pendiente: ${euro(invoiceBalance(i))}.`,fields:[{name:'amount',label:'Importe (€)',type:'number',min:0.01,max:invoiceBalance(i),step:'.01',value:invoiceBalance(i)}],submit:'Guardar movimiento',onSubmit:v=>a.dispatch({type:'invoice.pay',id:i.id,amount:Number(v.amount),key})})}}/>}
 {i.type==='Emitida' && a.role==='Dirección' && <button type="button" className="document-action invoice-remove"
   aria-label={`Eliminar factura ${documentNumber(i.code)}`} aria-haspopup="dialog" onClick={()=>confirmDelete(i)}>
   <Trash2 size={17} aria-hidden="true"/> Eliminar
 </button>}
 </div></article>)}{!invoices.length&&<p className="client-empty">Todavía no hay facturas guardadas.</p>}</div>
}
