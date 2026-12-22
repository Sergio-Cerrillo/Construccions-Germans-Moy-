import type { DemoState } from "./model"
export function emptyState(): DemoState {
  return { version: 1, leads: [], engagements: [], engagementFiles: [], quotes: [], jobs: [], employees: [], events: [], reports: [], absences: [], shifts: [], payrolls: [], invoices: [], expenses: [], purchases: [], materials: [], equipment: [], documents: [], movements: [], transactions: [], activity: [], preferences: { name: "Construccions Germans Moya", series: "FAC", reminder: false } }
}
