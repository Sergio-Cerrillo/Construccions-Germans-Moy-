import type { Quote } from './types'
import type { Job } from '../obras/types'

export function isActiveQuote(quote: Quote, jobs: Job[]) {
  if (['Rechazado', 'Caducado'].includes(quote.status)) return false
  return !jobs.some(job => job.status === 'Entregada' && (
    job.quoteId === quote.id || Boolean(quote.engagementId && job.engagementId === quote.engagementId)
  ))
}
