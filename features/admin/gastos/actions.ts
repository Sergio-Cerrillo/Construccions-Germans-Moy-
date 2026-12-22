"use server"

import { getPrivateSession } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

const bucket = "expense-documents"
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i

function amount(value: FormDataEntryValue | null) {
  const raw = String(value ?? "").trim().replace(",", ".")
  if (!raw) return null
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(raw)) throw new Error("Introduce un importe válido con hasta dos decimales.")
  return Number(raw)
}

function fileExtension(type: string, bytes: Uint8Array) {
  const header = new TextDecoder().decode(bytes.slice(0, 12))
  if (type === "application/pdf" && header.startsWith("%PDF-")) return "pdf"
  if (type === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpg"
  if (type === "image/png" && bytes[0] === 137 && header.slice(1, 4) === "PNG") return "png"
  if (type === "image/webp" && header.startsWith("RIFF") && header.endsWith("WEBP")) return "webp"
  throw new Error("Adjunta un PDF o una imagen JPG, PNG o WebP válida.")
}

export async function saveExpense(form: FormData) {
  const session = await getPrivateSession()
  if (session?.role !== "Dirección") throw new Error("No tienes permiso para gestionar gastos.")

  const id = String(form.get("id") || "")
  const previousRevision = String(form.get("revision") || "")
  const jobId = !previousRevision ? String(form.get("jobId") || "") : ""
  const title = String(form.get("title") || "").trim()
  const summary = String(form.get("summary") || "").trim()
  const net = amount(form.get("net"))
  const gross = amount(form.get("gross"))
  const remove = form.get("intent") === "remove"
  const upload = form.get("document")
  const file = !remove && upload instanceof File && upload.size ? upload : null

  if (!uuid.test(id) || (previousRevision && !uuid.test(previousRevision))) throw new Error("El gasto no es válido.")
  if (!title || title.length > 200 || summary.length > 5000) throw new Error("Revisa el título y el resumen.")
  if ((net === null) !== (gross === null) || (net !== null && gross !== null && gross < net)) {
    throw new Error("Indica ambos importes. El importe con IVA debe ser igual o superior al importe sin IVA.")
  }
  if (!previousRevision && !file && gross === null) throw new Error("Adjunta un documento o indica los importes.")
  if (file && file.size > 10 * 1024 * 1024) throw new Error("El documento puede ocupar hasta 10 MB.")

  const db = await createClient()
  if (jobId) {
    if (!uuid.test(jobId)) throw new Error("La obra no es válida.")
    const { data: job, error } = await db.from("jobs").select("id").eq("id", jobId).is("archived_at", null).maybeSingle()
    if (error || !job) throw new Error("La obra no está disponible.")
  }
  const storage = db.storage.from(bucket)
  const revision = crypto.randomUUID()
  let path: string | undefined
  if (file) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const extension = fileExtension(file.type, bytes)
    path = `${id}/${revision}.${extension}`
    const { error } = await storage.upload(path, bytes, { contentType: file.type })
    if (error) throw new Error("No se ha podido subir el documento.")
  }

  const values = {
    title, summary, net_amount: net, gross_amount: gross, revision,
    ...(file ? { document_path: path, document_name: file.name.slice(0, 255), document_type: file.type } :
      remove ? { document_path: null, document_name: null, document_type: null } : {}),
  }
  const query = previousRevision
    ? db.from("expenses").update(values).eq("id", id).eq("revision", previousRevision)
    : db.from("expenses").insert({ id, job_id: jobId || null, ...values })
  const { data, error } = await query.select("id").maybeSingle()
  if (error || !data) {
    if (path) {
      // A transport failure can leave the outcome unknown. Check before removing the upload.
      const current = await db.from("expenses").select("document_path").eq("id", id).maybeSingle()
      if (!current.error && current.data?.document_path === path) return true
      if (!current.error) await storage.remove([path])
    }
    throw new Error(error ? "No se ha podido guardar el gasto." : "El gasto ha cambiado. Cierra la ficha y vuelve a abrirla.")
  }

  const { data: retired } = await db.from("expense_file_cleanup").select("object_path").order("created_at").limit(50)
  if (retired?.length) {
    const paths = retired.map(row => row.object_path)
    const { error: cleanupError } = await storage.remove(paths)
    if (!cleanupError) await db.from("expense_file_cleanup").delete().in("object_path", paths)
  }
  return true
}
