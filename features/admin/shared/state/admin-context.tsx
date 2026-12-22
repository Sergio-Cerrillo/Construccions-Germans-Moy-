"use client"
import type { Command, DemoState, Module, Role } from "@/features/admin/shared/state/model"
import { type Editor } from "@/features/admin/shared/ui/editor-dialog"
import { type PrintItem } from "@/features/admin/shared/ui/printable"
import { createContext, useContext } from "react"

export type AdminContextValue = {
  employees: import("@/features/admin/personal/types").PrivateEmployee[]
  state: DemoState
  role: Role
  search: string
  jobFilter: string
  personFilter: string
  statusFilter: string
  nav: (module: Module, filter?: string, jobId?: string) => void
  openQuote:(id:string)=>void
  openInvoice: (jobId?: string, invoiceId?: string, source?: {leadId?:string;quoteId?:string;kind?:"outgoing"|"incoming"}) => void
  edit: (editor: Editor) => void
  print: (item: PrintItem) => void
  dispatch: (command: Command) => boolean | Promise<boolean>
}
export const AdminContext = createContext<AdminContextValue | null>(null)
export function useAdmin() {
  const value = useContext(AdminContext)
  if (!value) throw new Error("Missing admin context")
  return value
}
export const matches = (search: string, ...values: unknown[]) =>
  values
    .join(" ")
    .toLocaleLowerCase("es")
    .includes(search.toLocaleLowerCase("es"))
export const options = (values: string[]) =>
  values.map((value) => ({ value, label: value }))
export const selectedOptions = (
  values: { id: string; title?: string; name?: string }[],
) =>
  values.map((row) => ({
    value: row.id,
    label: row.title || row.name || row.id,
  }))
