"use client"

import { Trash2 } from "lucide-react"
import { useId, useRef, useState } from "react"
import { useAdmin } from "../shared/state/admin-context"
import { documentNumber } from "../shared/utils/document-number"
import type { Quote } from "./types"

export function QuoteDeleteButton({ quote, disabled = false, onDeleted }: {
  quote: Quote
  disabled?: boolean
  onDeleted?: () => void
}) {
  const { state, dispatch } = useAdmin()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const reference = documentNumber(quote.code)
  const job = state.jobs.find(j => j.quoteId === quote.id || j.linkedQuoteIds?.includes(quote.id) ||
    (quote.engagementId && j.engagementId === quote.engagementId))
  const invoice = state.invoices.find(item => item.quoteId === quote.id)
  const newer = state.quotes.find(item => item.previousVersionId === quote.id)
  const blocked = invoice
    ? `La factura ${invoice.code || invoice.description} utiliza este presupuesto. Revisa la factura en Facturas.`
    : job?.linkedQuoteIds?.includes(quote.id)
      ? `En Obras, abre «${job.title}» y pulsa «Quitar vínculo» junto a este presupuesto.`
      : job ? `Este presupuesto pertenece a la obra «${job.title}». No se puede borrar mientras esté vinculada.`
      : newer ? `Elimina primero la versión posterior ${documentNumber(newer.code)} · ${newer.title}.` : ""

  async function remove() {
    if (pending || blocked) return
    setPending(true)
    setError("")
    try {
      const deleted = await dispatch({ type: "quote.delete", id: quote.id })
      if (!deleted) return setError("No se pudo eliminar el presupuesto. Actualiza la lista y vuelve a intentarlo.")
      dialog.current?.close()
      onDeleted?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo confirmar la eliminación. Actualiza la lista.")
    } finally {
      setPending(false)
    }
  }

  return <>
    <button type="button" className="a-button danger" disabled={disabled || pending}
      aria-label={`Eliminar presupuesto ${reference} · ${quote.title}`} aria-haspopup="dialog"
      onClick={() => { setError(""); dialog.current?.showModal() }}>
      <Trash2 size={17} aria-hidden="true"/> Eliminar
    </button>
    <dialog ref={dialog} className="a-dialog" aria-labelledby={titleId}
      onCancel={event => { if (pending) event.preventDefault() }}>
      <div>
        <h2 id={titleId}>{blocked ? "Presupuesto vinculado" : "Eliminar presupuesto"}</h2>
        <p><strong>{reference} · {quote.title}</strong> · {quote.status}</p>
        <p>{blocked || "Se eliminarán el presupuesto y sus partidas. Esta acción no se puede deshacer."}</p>
        {error && <p role="alert" className="p-error">{error}</p>}
        <div className="a-dialog-actions">
          <button type="button" className="a-button secondary" disabled={pending}
            onClick={() => dialog.current?.close()}>{blocked ? "Entendido" : "Cancelar"}</button>
          {!blocked && <button type="button" className="a-button danger" disabled={pending} onClick={remove}>
            {pending ? "Eliminando…" : "Eliminar presupuesto"}
          </button>}
        </div>
      </div>
    </dialog>
  </>
}
