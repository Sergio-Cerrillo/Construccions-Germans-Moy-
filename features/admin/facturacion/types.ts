export type Invoice = {
  updatedAt?: string
  notes?: string
  id: string
  leadId?: string
  quoteId?: string
  supplierName?: string
  kind?: "outgoing" | "incoming"
  jobId: string
  type: string
  base: number
  tax: number
  paid: number
  date: string
  due: string
  description: string
  status?: string
  code?: string
  draft?: InvoiceDraft
  total?: number
}

export type InvoiceLine = {
  id: string
  title: string
  qty: number
  unit: string
  price: number
  discount: number
  tax: number
}
export type InvoiceDraft = {
  code: string
  notes?: string
  id: string
  leadId?: string
  quoteId?: string
  supplierName?: string
  kind?: "outgoing" | "incoming"
  jobId: string
  description: string
  date: string
  due: string
  discount: number
  lines: InvoiceLine[]
}
