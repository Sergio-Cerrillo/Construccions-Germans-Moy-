import type { Invoice } from './types'
import { invoiceBalance,invoiceTotal,money } from '../shared/state/model'
export function isPendingInvoice(invoice:Invoice) {
 return invoice.status!=='void'&&invoice.type!=='Rectificativa'&&invoiceBalance(invoice)>0
}
export function invoicePaymentStatus(invoice:Invoice) {
 if(invoice.status==='void')return 'Anulada'
 if(invoice.type==='Rectificativa')return 'Rectificativa'
 if(invoiceTotal(invoice)===0)return 'Sin saldo'
 if(isPendingInvoice(invoice))return invoice.type==='Recibida'?'Pendiente de pago':'Pendiente de cobro'
 return invoice.type==='Recibida'?'Pagada':'Cobrada'
}

export function collectionTotals(invoices:Invoice[]){
 const active=invoices.filter(i=>i.status!=='void'&&i.type==='Emitida')
 return {collected:money(active.reduce((sum,i)=>sum+Math.min(Math.max(i.paid,0),Math.max(invoiceTotal(i),0)),0)),pending:money(active.reduce((sum,i)=>sum+Math.max(invoiceBalance(i),0),0))}
}
