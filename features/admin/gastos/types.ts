export type Expense = {
  id: string
  jobId: string | null
  title: string
  summary: string
  net: number | null
  gross: number | null
  documentName: string | null
  revision: string
}
