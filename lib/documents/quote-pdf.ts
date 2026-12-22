import type { Quote } from '../../features/admin/presupuestos/types'
import type { Lead } from '../../features/admin/crm/types'
import { quoteSections } from '../../features/admin/presupuestos/sections'
import { quoteTotals } from '../../features/admin/shared/state/model'
import { renderCommercialPDF, pdfDate, type DocumentParty } from './commercial-pdf'
export { fiscalIdentity } from './commercial-pdf'

export async function makeQuotePDF(quote: Quote, client: Lead, options: { date?: string; validUntil?: string; notes?: string; recipient?: Partial<DocumentParty> } = {}) {
  const totals = quoteTotals(quote)
  return renderCommercialPDF({
    compactHeader:true, label: 'PRESUPUESTO', reference: quote.code || 'Sin número', title: quote.title,
    status: quote.status==='Borrador'?undefined:quote.status, recipientLabel:'', recipient: { name: client.name, email: client.email, phone: client.phone, ...options.recipient },
    metadata: [{ label: 'Fecha', value: pdfDate(options.date) }, { label: 'Válido hasta', value: pdfDate(options.validUntil) }],
    sections: quoteSections(quote).map(section => ({ title: section.title, rows: section.lines.map(row => ({ description: row.title, quantity: row.qty, unit: row.unit, price: row.price, discount: row.discount || 0, amount: Math.round((row.qty * row.price * (1 - (row.discount || 0) / 100) + Number.EPSILON) * 100) / 100 })) })),
    summary: [{ label: 'Subtotal', amount: totals.subtotal }, ...(quote.discount ? [{ label: `Descuento general (${quote.discount}%)`, amount: totals.subtotal - totals.base }] : []), { label: 'Base imponible', amount: totals.base }, { label: `IVA (${quote.tax}%)`, amount: totals.tax }],
    total: totals.total, notes: (options.notes??quote.notes) ? [(options.notes??quote.notes)!] : [],
  })
}
