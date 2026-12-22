export type Line = {
  id: string
  chapter: string
  title: string
  qty: number
  unit: string
  cost: number
  price: number
  discount?: number
}

export type Quote = {
  notes?: string
  code?: string
  id: string
  engagementId?: string
  leadId: string
  title: string
  previousVersionId?: string
  version: number
  status: string
  discount: number
  tax: number
  sections?: {id:string;title:string}[]
  lines: Line[]
}
