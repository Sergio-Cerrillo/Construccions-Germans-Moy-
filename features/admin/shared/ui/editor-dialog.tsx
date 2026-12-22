"use client"

import { X } from "lucide-react"
import { useEffect, useRef, useState } from "react"

export type Field = {
  name: string
  label: string
  type?: string
  value?: string | number
  required?: boolean
  min?: number | string
  max?: number | string
  step?: string
  options?: { value: string; label: string }[]
  maxLength?: number
  hint?: string
}

export type Editor = {
  title: string
  description?: string
  fields: Field[]
  submit?: string
  destructive?: boolean
  onSubmit: (values: Record<string, string>) => boolean | Promise<boolean>
}

export function EditorDialog({
  editor,
  close,
}: {
  editor: Editor | null
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  useEffect(() => {
    if (editor) {
      setError("")
      ref.current?.showModal()
    } else ref.current?.close()
  }, [editor])
  return (
    <dialog
      ref={ref}
      className="a-dialog"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div>
        <button
          className="a-dialog-close"
          onClick={close}
          aria-label="Cerrar formulario"
        >
          <X size={20} />
        </button>
        
        <h2>{editor?.title}</h2>
        <p>
          {editor?.description ||
            "Los cambios se guardan únicamente en este navegador."}
        </p>
        {editor && (
          <form
            key={editor.title}
            onSubmit={async (e) => {
              e.preventDefault()
              setError("")
              setPending(true)
              const data = new FormData(e.currentTarget)
              const values: Record<string, string> = {}
              for (const [key, value] of data.entries()) {
                if (value instanceof File && value.size) {
                  if (
                    value.size > 1024 * 1024 ||
                    ![
                      "image/png",
                      "image/jpeg",
                      "image/webp",
                      "application/pdf",
                    ].includes(value.type)
                  ) {
                    setError(
                      "Adjunta una imagen o PDF de hasta 1 MB.",
                    )
                    setPending(false)
                    return
                  }
                  const bytes = new Uint8Array(await value.arrayBuffer())
                  let text = ""
                  for (const n of bytes) text += String.fromCharCode(n)
                  values[key] = `data:${value.type};base64,${btoa(text)}`
                } else values[key] = String(value instanceof File ? "" : value)
              }
              try {
                if (await editor.onSubmit(values)) close()
              } catch (e) {
                setError(e instanceof Error ? e.message : "Revisa los datos.")
              } finally {
                setPending(false)
              }
            }}
          >
            <div className="p-form-grid">
              {editor.fields.map((f) => (
                <label
                  key={f.name}
                  className={f.type === "textarea" ? "wide" : ""}
                >
                  {f.label}
                  {f.options ? (
                    <select
                      name={f.name}
                      defaultValue={f.value}
                      required={f.required !== false}
                    >
                      {f.options.map((o) => (
                        <option value={o.value} key={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea
                      name={f.name}
                      defaultValue={f.value}
                      required={f.required !== false}
                      maxLength={f.maxLength||2000}
                      rows={3}
                    />
                  ) : (
                    <input
                      name={f.name}
                      type={f.type || "text"}
                      defaultValue={f.type === "file" ? undefined : f.value}
                      required={f.required !== false}
                      min={f.min}
                      max={f.max}
                      step={f.step}
                      maxLength={f.type === "text" || !f.type ? 200 : undefined}
                      accept={
                        f.type === "file"
                          ? "image/png,image/jpeg,image/webp,application/pdf"
                          : undefined
                      }
                    />
                  )}
                  {f.hint && <small>{f.hint}</small>}
                </label>
              ))}
            </div>
            {error && (
              <p className="p-error" role="alert">
                {error}
              </p>
            )}
            <div className="a-dialog-actions">
              <button
                type="button"
                className="a-button secondary"
                onClick={close}
              >
                Cancelar
              </button>
              <button className={`a-button${editor.destructive ? " danger" : ""}`} disabled={pending}>
                {pending ? editor.destructive ? "Eliminando…" : "Guardando…" : editor.submit || "Guardar"}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  )
}
