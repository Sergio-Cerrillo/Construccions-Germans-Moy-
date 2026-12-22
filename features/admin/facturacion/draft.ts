import type { InvoiceDraft, InvoiceLine } from './types'
import type { Job } from '../obras/types'
import type { Quote } from '../presupuestos/types'
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
export function invoiceDraftTotals(draft: Pick<InvoiceDraft, 'lines' | 'discount'>) {
  const subtotal = round(draft.lines.reduce((sum, l) => sum + round(l.qty * l.price * (1 - l.discount / 100)), 0))
  const base = round(subtotal * (1 - draft.discount / 100))
  const tax = round(draft.lines.reduce((sum, l) => sum + round(round(l.qty * l.price * (1 - l.discount / 100)) * (1 - draft.discount / 100) * l.tax / 100), 0))
  return { subtotal, base, tax, total: round(base + tax) }
}
export function draftFromJob(job: Job, quote: Quote | undefined, date: string, relatedQuotes: Quote[] = []): InvoiceDraft {
  const accepted = job.engagementId ? relatedQuotes.filter(q => q.engagementId === job.engagementId && q.status === "Aceptado") : []
  if (accepted.length > 1) {
    return { id: crypto.randomUUID(), code: "", jobId: job.id, description: job.title, date, due: date, discount: 0, lines: accepted.flatMap(q => q.lines.map(l => ({id:crypto.randomUUID(),title:l.title,qty:l.qty,unit:l.unit,price:l.price,discount:100-(100-(l.discount ?? 0))*(1-q.discount/100),tax:q.tax}))) }
  }
  const lines: InvoiceLine[] = quote?.lines.length ? quote.lines.map(l => ({ id: crypto.randomUUID(), title: l.title, qty: l.qty, unit: l.unit, price: l.price, discount: l.discount ?? 0, tax: quote.tax })) : [{ id: crypto.randomUUID(), title: job.title, qty: 1, unit: 'ud', price: job.budget, discount: 0, tax: 21 }]
  return { id: crypto.randomUUID(), code: '', jobId: job.id, description: job.title, date, due: date, discount: quote?.discount ?? 0, lines }
}

export function draftFromQuote(quote:Quote|undefined,date:string,leadId='',kind:'outgoing'|'incoming'='outgoing'):InvoiceDraft {
 return {id:crypto.randomUUID(),code:'',jobId:'',leadId:quote?.leadId||leadId,quoteId:quote?.id,kind,description:quote?.title||'',date,due:date,discount:quote?.discount||0,lines:quote?.lines.length?quote.lines.map(l=>({id:crypto.randomUUID(),title:l.title,qty:l.qty,unit:l.unit,price:l.price,discount:l.discount||0,tax:quote.tax})):[{id:crypto.randomUUID(),title:'',qty:1,unit:'ud',price:0,discount:0,tax:21}]}
}
