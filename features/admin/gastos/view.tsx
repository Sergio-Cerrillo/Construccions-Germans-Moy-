"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { InvoicesView } from "@/features/admin/facturacion/view"
import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { matches } from "@/features/admin/shared/state/admin-context"
import { euro } from "@/features/admin/shared/state/model"
import { useDemo } from "@/features/admin/shared/state/provider"
import { Empty } from "@/features/admin/shared/ui/empty"
import { Stat } from "@/features/admin/shared/ui/stat"
import { saveExpense } from "./actions"
import type { Expense } from "./types"

function ExpenseEditor({ expense, jobId, close }: { expense?: Expense; jobId: string; close: () => void }) {
  const { refreshCRM } = useDemo()
  const ref = useRef<HTMLDialogElement>(null)
  const [id] = useState(() => expense?.id ?? crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [confirmRemoval, setConfirmRemoval] = useState(false)

  useEffect(() => { ref.current?.showModal() }, [])

  async function persist(form: FormData) {
    if (busy) return
    setBusy(true)
    setError("")
    form.set("id", id)
    form.set("revision", expense?.revision || "")
    if (!expense && jobId) form.set("jobId", jobId)
    try {
      await saveExpense(form)
      await refreshCRM(["expenses"], true).catch(() => undefined)
      close()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se ha podido guardar el gasto.")
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void persist(new FormData(event.currentTarget))
  }

  function removeDocument() {
    if (!expense) return
    const form = new FormData()
    form.set("intent", "remove")
    form.set("title", expense.title)
    form.set("summary", expense.summary)
    form.set("net", expense.net?.toString() ?? "")
    form.set("gross", expense.gross?.toString() ?? "")
    void persist(form)
  }

  return (
    <dialog ref={ref} className="a-dialog" aria-labelledby="expense-editor-title" onCancel={event => {
      event.preventDefault()
      if (!busy) close()
    }}>
      <div>
        <h2 id="expense-editor-title">{expense ? "Editar gasto" : "Registrar gasto"}</h2>
        <form onSubmit={submit}>
          <div className="p-form-grid">
            <label className="wide">Título<input name="title" autoFocus defaultValue={expense?.title} maxLength={200} required /></label>
            <label className="wide">Resumen<textarea name="summary" defaultValue={expense?.summary} rows={3} maxLength={5000} /></label>
            <label>Importe sin IVA (€)<input name="net" inputMode="decimal" defaultValue={expense?.net ?? ""} /></label>
            <label>Importe con IVA (€)<input name="gross" inputMode="decimal" defaultValue={expense?.gross ?? ""} /></label>
            <label className="wide">
              {expense?.documentName ? "Sustituir documento" : "Adjuntar documento"}
              <input name="document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" />
              <small>PDF, JPG, PNG o WebP de hasta 10 MB.</small>
            </label>
          </div>
          {expense?.documentName && (
            <div className="a-action-row">
              <small>{expense.documentName}</small>
              {confirmRemoval ? (
                <>
                  <button type="button" className="a-button danger" disabled={busy} onClick={removeDocument}>Confirmar eliminación del archivo</button>
                  <button type="button" className="a-button secondary" disabled={busy} onClick={() => setConfirmRemoval(false)}>Volver</button>
                </>
              ) : <button type="button" className="a-link" disabled={busy} onClick={() => setConfirmRemoval(true)}>Eliminar documento</button>}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="a-action-row">
            <button type="submit" className="a-button" disabled={busy}>{busy ? "Guardando…" : "Guardar gasto"}</button>
            <button type="button" className="a-button secondary" disabled={busy} onClick={close}>Cancelar</button>
          </div>
        </form>
      </div>
    </dialog>
  )
}

export function ExpensePreview({ expense, close }: { expense: Expense; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const url = `/api/gastos/${expense.id}/documento`
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="a-dialog expense-preview" aria-labelledby="expense-preview-title" onCancel={close}>
      <div>
        <h2 id="expense-preview-title">{expense.documentName}</h2>
        <iframe title={expense.documentName || "Documento del gasto"} src={url} />
        <div className="a-action-row">
          <a className="a-link" href={url} target="_blank" rel="noopener noreferrer">Abrir en otra pestaña</a>
          <button type="button" className="a-button secondary" onClick={close}>Cerrar</button>
        </div>
      </div>
    </dialog>
  )
}

export function ExpensesView() {
  const a = useActions()
  const [search, setSearch] = useState("")
  const [editor, setEditor] = useState<Expense | "new" | null>(null)
  const [preview, setPreview] = useState<Expense | null>(null)
  const expenses = (a.state.expenses ?? []).filter(expense => !a.jobFilter || expense.jobId === a.jobFilter)
  const rows = expenses.filter(expense => matches(search, expense.title, expense.summary, expense.documentName))
  const hasLegacy = a.state.invoices.some(invoice => invoice.type === "Recibida" && (!a.jobFilter || invoice.jobId === a.jobFilter))

  return (
    <>
      <div className="a-toolbar">
        <input className="workspace-search" type="search" aria-label="Buscar gasto" placeholder="Buscar gasto" value={search} onChange={event => setSearch(event.target.value)} />
        <button className="a-button" onClick={() => setEditor("new")}>Registrar gasto</button>
      </div>
      <div className="a-stats workspace-stats invoice-stats-two">
        <Stat title="Gastos sin IVA" detail="Registros con importe" value={euro(expenses.reduce((sum, expense) => sum + (expense.net ?? 0), 0))} />
        <Stat title="Gastos con IVA" detail="Registros con importe" value={euro(expenses.reduce((sum, expense) => sum + (expense.gross ?? 0), 0))} />
      </div>
      {rows.length ? (
        <div className="expense-list">
          {rows.map(expense => (
            <article key={expense.id} className="a-timeline-note expense-row">
              <div>
                <h3>{expense.title}</h3>
                {expense.summary && <p>{expense.summary}</p>}
                {expense.jobId && <small>{a.jobs.find(job => job.id === expense.jobId)?.title}</small>}
              </div>
              <div>
                {expense.net === null || expense.gross === null ? <span>Pendiente de importe</span> : (
                  <><strong>{euro(expense.gross)} con IVA</strong><small>{euro(expense.net)} sin IVA</small></>
                )}
                <div className="a-action-row">
                  {expense.documentName && <button className="a-link" onClick={() => setPreview(expense)}>Previsualizar documento</button>}
                  <button className="a-link" onClick={() => setEditor(expense)}>Editar gasto</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : <Empty>{search ? "No hay gastos que coincidan con la búsqueda." : "Aún no hay gastos registrados."}</Empty>}
      {hasLegacy && <InvoicesView incoming />}
      {editor && <ExpenseEditor jobId={a.jobFilter} expense={editor === "new" ? undefined : editor} close={() => setEditor(null)} />}
      {preview && <ExpensePreview expense={preview} close={() => setPreview(null)} />}
    </>
  )
}
