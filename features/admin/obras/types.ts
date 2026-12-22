export type JobEntry = { id: string; kind: string; text: string; date: string }

export type Job = {
  id: string
  engagementId?: string
  quoteId: string
  linkedQuoteIds?: string[]
  leadId: string
  title: string
  archived?: boolean
  status: string
  budget: number
  plannedCost: number
  actualCost: number
  progress: number
  assignedEmployeeIds: string[]
  start: string
  end: string
  entries: JobEntry[]
  tasks: { id: string; title: string; done: boolean }[]
}
