import { getPrivateSession } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import { makeInvoicePDF } from '@/lib/documents/invoice-pdf'
import { editableDocumentNumber } from '@/features/admin/shared/utils/document-number'
import type { InvoiceDraft } from '@/features/admin/facturacion/types'

export const runtime = 'nodejs'
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getPrivateSession()
  if (!session || session.role !== "Dirección") return new Response('Sin acceso', { status: 403 })
  try {
    const { id } = await params
    const db = await createClient()
    const { data: invoice, error } = await db.from('invoices').select('id,code,notes,kind,status,issued_on,due_on,description,discount_percent,customer_snapshot,contacts(name,email,phone,tax_id,address),quotes(code),original:invoices!original_invoice_id(code),invoice_lines(id,position,title,quantity,unit,unit_price,discount_percent,tax_percent),payments(amount)').eq('id', id).single()
    if (error || !invoice) return new Response('Factura no encontrada', { status: 404 })
    const code = editableDocumentNumber(invoice.code)
    if (!code) return new Response('Introduce y guarda el número de factura antes de descargarla.', { status: 400 })
    const contact = Array.isArray(invoice.contacts) ? invoice.contacts[0] : invoice.contacts
    const snapshot = invoice.customer_snapshot && typeof invoice.customer_snapshot === 'object' && !Array.isArray(invoice.customer_snapshot) ? invoice.customer_snapshot as Record<string, unknown> : {}
    const field = (key: string, fallback?: string | null) => typeof snapshot[key] === 'string' && snapshot[key].trim() ? snapshot[key] as string : fallback || ''
    const quote = Array.isArray(invoice.quotes) ? invoice.quotes[0] : invoice.quotes
    const original = Array.isArray(invoice.original) ? invoice.original[0] : invoice.original
    const draft: InvoiceDraft = {
      notes:invoice.notes||"", id: invoice.id, code, jobId: '', description: invoice.description || 'Factura', date: invoice.issued_on, due: invoice.due_on || invoice.issued_on,
      discount: Number(invoice.discount_percent || 0),
      lines: (invoice.invoice_lines || []).sort((a, b) => a.position - b.position).map(row => ({ id: row.id, title: row.title, qty: Number(row.quantity), unit: row.unit || 'ud', price: Number(row.unit_price), discount: Number(row.discount_percent || 0), tax: Number(row.tax_percent) })),
    }
    const pdf = await makeInvoicePDF({
      draft, status: invoice.status, kind: invoice.kind,
      recipient: { name: field('name', contact?.name) || (invoice.kind === 'incoming' ? 'Proveedor sin nombre' : 'Cliente sin nombre'), email: field('email', contact?.email), phone: field('phone', contact?.phone), taxId: field('tax_id', contact?.tax_id), address: field('address', contact?.address) },
      paid: (invoice.payments || []).reduce((sum, payment) => sum + Number(payment.amount), 0),
      quoteCode: editableDocumentNumber(quote?.code), originalCode: editableDocumentNumber(original?.code),
    })
    return new Response(Buffer.from(pdf), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="Factura-${code.replace(/[^A-Za-z0-9_-]/g, '-')}.pdf"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } })
  } catch {
    return new Response('No se ha podido generar la factura PDF. Inténtalo de nuevo.', { status: 500 })
  }
}
