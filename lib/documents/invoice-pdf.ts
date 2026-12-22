import type { InvoiceDraft } from '../../features/admin/facturacion/types'
import { invoiceDraftTotals } from '../../features/admin/facturacion/draft'
import { renderCommercialPDF, pdfDate, type DocumentParty } from './commercial-pdf'
export type InvoicePDF = { draft: InvoiceDraft; recipient: DocumentParty; status: string; kind: string; paid: number; quoteCode?: string; originalCode?: string }
export async function makeInvoicePDF({ draft, recipient, status, kind, paid, quoteCode, originalCode }: InvoicePDF) {
  const totals = invoiceDraftTotals(draft), sign = kind === 'credit' ? -1 : 1
  const rates = [...new Set(draft.lines.map(row => row.tax))].sort((a, b) => a - b)
  const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100
  return renderCommercialPDF({
    label: kind === 'incoming' ? 'FACTURA RECIBIDA' : kind === 'credit' ? 'FACTURA RECTIFICATIVA' : 'FACTURA',
    reference: draft.code, title: draft.description,
    status: status === 'void' ? 'Anulada' : undefined,
    recipientLabel: kind === 'incoming' ? 'PROVEEDOR' : 'CLIENTE', recipient,
    metadata: [{ label: 'Fecha', value: pdfDate(draft.date) }, { label: 'Vencimiento', value: pdfDate(draft.due) }, { label: 'Presupuesto', value: quoteCode || '' }, { label: 'Factura rectificada', value: originalCode || '' }],
    showTaxColumn: true,
    sections: [{ title: 'Detalle de la factura', rows: draft.lines.map(row => ({ description: row.title, quantity: row.qty, unit: row.unit, price: row.price, discount: row.discount || 0, tax: row.tax, amount: sign * round(row.qty * row.price * (1 - row.discount / 100)) })) }],
    summary: [{ label: 'Subtotal', amount: sign * totals.subtotal }, ...(draft.discount ? [{ label: `Descuento general (${draft.discount}%)`, amount: sign * (totals.subtotal - totals.base) }] : []), { label: 'Base imponible', amount: sign * totals.base }, ...rates.map(rate => ({ label: `IVA (${rate}%)`, amount: sign * round(draft.lines.filter(row => row.tax === rate).reduce((sum, row) => sum + round(round(row.qty * row.price * (1 - row.discount / 100)) * (1 - draft.discount / 100) * rate / 100), 0)) }))],
    total: sign * totals.total,
    notes: draft.notes?.trim() ? [draft.notes] : [],
  })
}
