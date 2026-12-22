"use client"

import { useState } from "react"
import { ExpensePreview } from "@/features/admin/gastos/view"
import type { Expense } from "@/features/admin/gastos/types"
import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { euro, invoiceTotal, quoteTotals } from "@/features/admin/shared/state/model"
import type { Job } from "./types"

type LinkKind = "client" | "quote" | "expense" | "legacy-expense"
type Option = { value: string; label: string }

export function JobLinks({ job }: { job: Job }) {
  const a = useActions()
  const [preview, setPreview] = useState<Expense | null>(null)
  const expenses = a.state.expenses ?? []
  const legacy = a.state.invoices.filter(invoice => invoice.type === "Recibida" && invoice.status !== "void")
  const jobExpenses = expenses.filter(expense => expense.jobId === job.id)
  const legacyExpenses = legacy.filter(invoice => invoice.jobId === job.id)
  const quoteIds = new Set([job.quoteId, ...(job.linkedQuoteIds ?? [])])
  const quotes = a.state.quotes.filter(quote => quoteIds.has(quote.id))
  const usedQuotes = new Set(a.jobs.flatMap(row => [row.quoteId, ...(row.linkedQuoteIds ?? [])]))
  const client = a.state.leads.find(lead => lead.id === job.leadId)
  const priority = (leadId: string) => leadId && leadId === job.leadId ? 0 : leadId ? 2 : 1
  const quoteOptions = a.state.quotes.filter(quote => !usedQuotes.has(quote.id))
    .sort((left, right) => priority(left.leadId) - priority(right.leadId))
    .map(quote => ({
      value: quote.id,
      label: [quote.code || quote.title, quote.code && quote.title, a.state.leads.find(lead => lead.id === quote.leadId)?.name || "Sin cliente", quote.status].filter(Boolean).join(" · "),
    }))
  const expenseOptions = expenses.filter(expense => !expense.jobId).map(expense => ({ value: expense.id, label: expense.title }))
  const legacyOptions = legacy.filter(invoice => !invoice.jobId).map(invoice => ({
    value: invoice.id, label: [invoice.code, invoice.description, invoice.supplierName].filter(Boolean).join(" · "),
  }))

  const save = (kind: LinkKind, recordId: string, link: boolean) =>
    a.dispatch({ type: "job.link", kind, recordId, link, jobId: job.id })

  function select(kind: LinkKind, title: string, label: string, choices: Option[], current = "") {
    a.edit({
      title,
      description: job.title,
      submit: "Guardar vínculo",
      fields: [{
        name: "record", label, value: current, required: kind !== "client",
        options: [{ value: "", label: kind === "client" ? "Sin cliente" : "Selecciona un registro" }, ...choices],
      }],
      onSubmit: values => save(kind, values.record, true),
    })
  }

  function unlink(kind: LinkKind, id: string, title: string) {
    a.edit({
      title: "Quitar vínculo",
      description: `${title} dejará de estar vinculado a «${job.title}».`,
      fields: [],
      submit: "Quitar vínculo",
      onSubmit: () => save(kind, id, false),
    })
  }

  const gross = jobExpenses.reduce((sum, expense) => sum + (expense.gross ?? 0), 0)
    + legacyExpenses.reduce((sum, invoice) => sum + invoiceTotal(invoice), 0)
  const net = jobExpenses.reduce((sum, expense) => sum + (expense.net ?? 0), 0)
    + legacyExpenses.reduce((sum, invoice) => sum + invoice.base, 0)
  const missingAmounts = jobExpenses.filter(expense => expense.gross === null).length

  return (
    <div className="expense-list">
      <section>
        <h3>Cliente</h3>
        <p>{client?.name || "Sin cliente asignado"}</p>
        {!job.archived && <button className="a-button secondary" onClick={() => select("client", "Asignar cliente", "Cliente",
          a.state.leads.map(lead => ({ value: lead.id, label: lead.name })), job.leadId)}>Asignar cliente</button>}
      </section>
      <section>
        <h3>Presupuestos</h3>
        {quotes.map(quote => (
          <article className="a-timeline-note expense-row" key={quote.id}>
            <div>
              <button className="a-link" onClick={() => a.openQuote(quote.id)}>{quote.title}</button>
              <small>{[quote.code, quote.status, euro(quoteTotals(quote).base), quote.id === job.quoteId && "Presupuesto de origen"].filter(Boolean).join(" · ")}</small>
            </div>
            {!job.archived && quote.id !== job.quoteId && <button className="a-link" onClick={() => unlink("quote", quote.id, quote.title)}>Quitar vínculo</button>}
          </article>
        ))}
        {!quotes.length && <p>Sin presupuestos vinculados.</p>}
        {!job.archived && <button className="a-button secondary" disabled={!quoteOptions.length} onClick={() => select("quote", "Vincular presupuesto", "Presupuesto", quoteOptions)}>Vincular presupuesto</button>}
      </section>
      <section>
        <h3>Gastos</h3>
        {jobExpenses.map(expense => (
          <article className="a-timeline-note expense-row" key={expense.id}>
            <div>
              <strong>{expense.title}</strong>
              <small>{expense.gross === null ? "Pendiente de importe" : `${euro(expense.gross)} con IVA`}</small>
            </div>
            <div className="a-action-row">
              {expense.documentName && <button className="a-link" onClick={() => setPreview(expense)}>Previsualizar documento</button>}
              {!job.archived && <button className="a-link" onClick={() => unlink("expense", expense.id, expense.title)}>Quitar vínculo</button>}
            </div>
          </article>
        ))}
        {legacyExpenses.map(invoice => (
          <article className="a-timeline-note expense-row" key={invoice.id}>
            <div>
              <button className="a-link" onClick={() => a.openInvoice(undefined, invoice.id)}>{invoice.description || invoice.code}</button>
              <small>{euro(invoiceTotal(invoice))} con IVA</small>
            </div>
            {!job.archived && <button className="a-link" onClick={() => unlink("legacy-expense", invoice.id, invoice.description || invoice.code || "Factura recibida")}>Quitar vínculo</button>}
          </article>
        ))}
        {jobExpenses.length + legacyExpenses.length > 0
          ? <p>{euro(net)} sin IVA · {euro(gross)} con IVA{missingAmounts > 0 && ` · ${missingAmounts} pendiente(s) de importe`}</p>
          : <p>Sin gastos vinculados.</p>}
        {!job.archived && <div className="a-action-row">
          <button className="a-button secondary" disabled={!expenseOptions.length} onClick={() => select("expense", "Vincular gasto", "Gasto", expenseOptions)}>Vincular gasto</button>
          {legacyOptions.length > 0 && <button className="a-button secondary" onClick={() => select("legacy-expense", "Vincular factura recibida anterior", "Factura", legacyOptions)}>Vincular factura anterior</button>}
        </div>}
      </section>
      {preview && <ExpensePreview expense={preview} close={() => setPreview(null)} />}
    </div>
  )
}
