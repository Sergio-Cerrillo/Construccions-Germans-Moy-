"use client"

import { LoadingLogo } from "@/features/admin/shared/ui/loading-logo"
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist"
import { documentNumber, editableDocumentNumber } from "../shared/utils/document-number"
import type { Quote } from "./types"

export function QuotePreview({ quote, onClose }: { quote: Quote; onClose: () => void }) {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [pdf, setPdf] = useState<PDFDocumentProxy>()
  const [page, setPage] = useState(1)
  const [renderedPage, setRenderedPage] = useState(0)
  const [error, setError] = useState("")
  const [attempt, setAttempt] = useState(0)
  const pdfHref = `/api/presupuestos/${quote.id}/pdf`

  useEffect(() => {
    const element = dialog.current
    const previousFocus = document.activeElement
    const overflow = document.body.style.overflow
    element?.showModal()
    document.body.style.overflow = "hidden"
    return () => {
      element?.close()
      document.body.style.overflow = overflow
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus()
    }
  }, [])

  useEffect(() => {
    let active = true
    let task: PDFDocumentLoadingTask | undefined
    async function load() {
      try {
        const { loadQuotePdf } = await import("./quote-pdf-renderer")
        if (!active) return
        task = loadQuotePdf(`${pdfHref}?preview=1`)
        const loaded = await task.promise
        if (active) setPdf(loaded)
      } catch {
        if (active) setError("No se pudo cargar el presupuesto.")
      }
    }
    void load()
    return () => {
      active = false
      void task?.destroy().catch(() => {})
    }
  }, [pdfHref, attempt])

  useEffect(() => {
    if (!pdf) return
    let active = true
    let render: RenderTask | undefined
    async function draw(document: PDFDocumentProxy) {
      try {
        const pdfPage = await document.getPage(page)
        if (!active) return
        if (!canvas.current) throw new Error("Missing preview canvas")
        const viewport = pdfPage.getViewport({ scale: 2 })
        canvas.current.width = Math.ceil(viewport.width)
        canvas.current.height = Math.ceil(viewport.height)
        render = pdfPage.render({ canvas: canvas.current, viewport })
        await render.promise
        if (active) setRenderedPage(page)
      } catch {
        if (active) setError("No se pudo mostrar esta página del presupuesto.")
      }
    }
    void draw(pdf)
    return () => { active = false; render?.cancel() }
  }, [pdf, page])

  function retry() {
    setPdf(undefined)
    setPage(1)
    setRenderedPage(0)
    setError("")
    setAttempt(value => value + 1)
  }

  return <dialog ref={dialog} className="quote-preview" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="quote-preview-frame">
      <header className="quote-preview-header">
        <div>
          <h2 id={titleId}>Vista previa del presupuesto</h2>
          <p>{documentNumber(quote.code)} · {quote.title}</p>
        </div>
        <div className="quote-preview-actions">
          {editableDocumentNumber(quote.code) && <a className="quote-list-action" href={pdfHref}
            aria-label="Descargar PDF" title="Descargar PDF"><Download size={18} aria-hidden="true"/></a>}
          <button type="button" className="quote-list-action" autoFocus onClick={onClose}
            aria-label="Cerrar vista previa" title="Cerrar"><X size={20} aria-hidden="true"/></button>
        </div>
      </header>
      <div className="quote-preview-content" aria-busy={!error && renderedPage !== page}>
        {error ? <div className="quote-preview-message">
          <p role="alert">{error}</p>
          <button type="button" className="a-button secondary" onClick={retry}>Reintentar</button>
        </div> : renderedPage !== page && <LoadingLogo label="Cargando página…" />}
        <canvas ref={canvas} hidden={Boolean(error) || renderedPage !== page} role="img"
          aria-label={`Página ${page} del presupuesto ${quote.title}`}/>
      </div>
      {pdf && pdf.numPages > 1 && <nav className="quote-preview-pagination" aria-label="Páginas del presupuesto">
        <button type="button" className="quote-list-action" disabled={page === 1 || Boolean(error)}
          onClick={() => setPage(current => current - 1)} aria-label="Página anterior">
          <ChevronLeft size={20} aria-hidden="true"/>
        </button>
        <span aria-live="polite">{page} de {pdf.numPages}</span>
        <button type="button" className="quote-list-action" disabled={page === pdf.numPages || Boolean(error)}
          onClick={() => setPage(current => current + 1)} aria-label="Página siguiente">
          <ChevronRight size={20} aria-hidden="true"/>
        </button>
      </nav>}
    </div>
  </dialog>
}
