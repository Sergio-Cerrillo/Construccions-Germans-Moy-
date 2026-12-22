import type { Job } from '../obras/types'
import type { Quote } from '../presupuestos/types'
import { quoteTotals } from '../shared/state/model'

export function invoiceDefaults(job: Job | undefined, quote: Quote | undefined) {
  return {
    description: job?.title || '',
    base: quote ? quoteTotals(quote).base : job?.budget || 0,
    tax: quote?.tax ?? 21,
  }
}
