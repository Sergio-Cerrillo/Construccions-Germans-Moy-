"use server"

import { getPrivateSession } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin"
import type { Command } from "../shared/state/model"
import { invoiceDraftTotals } from "../facturacion/draft"
import type { InvoiceDraft } from "../facturacion/types"
import { editableDocumentNumber, requireDocumentNumber } from "../shared/utils/document-number"
import { CRM_RESOURCES, type CRMResource } from "../shared/state/crm-resources"
import { emptyState } from "../shared/state/empty-state"

async function crmSession() {
  const session = await getPrivateSession()
  if (!session || session.role !== "Dirección") throw new Error("No tienes permiso para gestionar el CRM.")
  return session
}

async function cleanupDeletedJobFiles() {
  if (!hasAdminKey()) return
  try {
    const admin = createAdminClient()
    const { data: files, error } = await admin.from("job_deletion_files").select("id,bucket_id,object_path").order("created_at").limit(100)
    if (error || !files?.length) return
    for (const bucket of new Set(files.map(file => file.bucket_id))) {
      const batch = files.filter(file => file.bucket_id === bucket)
      const { error: removalError } = await admin.storage.from(bucket).remove(batch.map(file => file.object_path))
      if (!removalError) await admin.from("job_deletion_files").delete().in("id", batch.map(file => file.id))
    }
  } catch {
    // The database deletion already committed; keep pending files for a retry.
  }
}
const statuses: Record<string, string> = { new: "Nueva", contacted: "En seguimiento", visit: "Visita", quoted: "Presupuesto", won: "Presupuesto aceptado", lost: "Archivada" }
const quoteStatuses: Record<string, string> = { draft: "Borrador", sent: "Enviado", accepted: "Aceptado", rejected: "Rechazado", expired: "Caducado" }
const jobStatuses: Record<string, string> = { planning: "Planificación", active: "En curso", paused: "Pausada", delivered: "Entregada", closed: "Entregada" }
const text = (value: unknown, label: string, max: number) => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) throw new Error(`Revisa ${label}.`)
  return value.trim()
}

async function readAllPages<Row, ErrorType>(read: (from: number, to: number) => PromiseLike<{data: Row[] | null; error: ErrorType | null}>) {
  const pageSize = 250
  const rows: Row[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await read(from, from + pageSize - 1)
    if (error || !data) return { data: null, error }
    rows.push(...data)
    if (data.length < pageSize) return { data: rows, error: null }
  }
}

export async function loadCRM(resources: CRMResource[] = [...CRM_RESOURCES]) {
  const session = await getPrivateSession()
  if (!session) throw new Error("No tienes permiso para consultar estos datos.")
  const db = await createClient()
  if (!Array.isArray(resources) || resources.some(r=>!CRM_RESOURCES.includes(r))) throw new Error("Solicitud de datos no válida.")
  const worker = session.role === "Operario"
  if (worker && resources.some(r => r !== "jobs" && r !== "events")) throw new Error("No tienes permiso para consultar estos datos.")
  const wanted = new Set(resources)
  const empty = () => Promise.resolve({data:[],error:null})
  const results = await Promise.all([
    wanted.has("clients") ? readAllPages((from,to) => db.from("leads").select("id,name,email,phone,service,message,status,owner_id,received_at,contact_id").order("received_at", { ascending: false }).order("id").range(from,to)) : empty(),
    wanted.has("clients") ? readAllPages((from,to) => db.from("lead_notes").select("id,lead_id,body,created_at,kind,profiles(display_name)").order("created_at").order("id").range(from,to)) : empty(),
    wanted.has("quotes") ? readAllPages((from,to) => db.from("quotes").select("id,lead_id,code,terms,sections,engagement_id,title,version,previous_version_id,status,discount_percent,tax_percent,quote_lines(id,position,chapter,title,quantity,unit,unit_cost,unit_price,discount_percent)").order("created_at", { ascending: false }).order("id").range(from,to)) : empty(),
    wanted.has("jobs") ? readAllPages((from,to) => db.from("jobs").select("id,engagement_id,quote_id,lead_id,contact_id,title,status,archived_at,progress,starts_on,ends_on,job_quote_links(quote_id),job_financials(budget,planned_cost),job_tasks(id,title,done),job_entries(id,kind,body,occurred_on),job_members(employee_id)").order("created_at", { ascending: false }).order("id").range(from,to)) : empty(),
    wanted.has("owners") || wanted.has("clients") ? readAllPages((from,to) => db.from("profiles").select("id,display_name").eq("active", true).order("id").range(from,to)) : empty(),
    wanted.has("engagements") ? readAllPages((from,to) => db.from("engagements").select("id,lead_id,title,created_at").order("created_at", { ascending: false }).order("id").range(from,to)) : empty(),
    wanted.has("files") ? readAllPages((from,to) => db.from("engagement_files").select("id,engagement_id,title,author,document_date,object_path,size_bytes").order("created_at", { ascending: false }).order("id").range(from,to)) : empty(),
    wanted.has("invoices") ? readAllPages((from,to) => db.from("invoices").select("id,updated_at,code,notes,job_id,lead_id,quote_id,kind,status,issued_on,due_on,description,contacts(name),discount_percent,invoice_lines(id,position,title,quantity,unit,unit_price,discount_percent,tax_percent),payments(amount)").order("created_at", { ascending: false }).order("id").range(from,to)) : empty(),
    wanted.has("events") ? readAllPages((from,to) => db.from("calendar_events").select("id,title,lead_id,job_id,employee_id,kind,starts_at,ends_at,notes,location,resource_label").order("starts_at").order("id").range(from,to)) : empty(),
    wanted.has("expenses") ? readAllPages((from,to) => db.from("expenses").select("id,job_id,title,summary,net_amount,gross_amount,document_name,revision").order("created_at", { ascending: false }).order("id").range(from,to)) : empty(),
  ])
  if (results[9].error?.code === "42P01" || results[9].error?.code === "PGRST205" || results[3].error?.code === "PGRST200") throw new Error("Aplica la migración 202611260024_job_links_and_expenses.sql en Supabase y recarga la página.")
  if (results.some(r => r.error?.code === "42703" || r.error?.code === "PGRST204")) throw new Error("Aplica las migraciones de Supabase hasta 202611260024_job_links_and_expenses.sql y recarga la página.")
  if (results.some(r => r.error)) throw new Error("No se han podido cargar los datos del CRM. Comprueba la conexión e inténtalo de nuevo.")
  const leads = results[0].data || []
  const notes = results[1].data || []
  const quotes = results[2].data || []
  const jobs = results[3].data || []
  const profiles = results[4].data || []
  const engagements = results[5].data || []
  const files = results[6].data || []
  const invoices = results[7].data || []
  const events = results[8].data || []
  const state = emptyState()
  state.engagements = engagements.map(e => ({ id:e.id,leadId:e.lead_id,title:e.title,date:e.created_at }))
  state.engagementFiles = files.map(f => ({ id:f.id,engagementId:f.engagement_id,title:f.title,author:f.author,date:f.document_date,path:f.object_path,size:f.size_bytes }))
  state.leads = leads.map(l => ({ id: l.id, name: l.name, email: l.email || "", phone: l.phone || "", service: l.service || "", message: l.message || "", status: statuses[l.status] || l.status, owner: profiles.find(p => p.id === l.owner_id)?.display_name || "Sin asignar", date: l.received_at, history: notes.filter(n=>n.lead_id===l.id).map(n=>({id:n.id,body:n.body,date:n.created_at,kind:n.kind||"note",author:(Array.isArray(n.profiles)?n.profiles[0]:n.profiles)?.display_name||"Equipo"})), notes: notes.filter(n => n.lead_id === l.id).map(n => `${new Date(n.created_at).toLocaleDateString("es-ES")} · ${n.body}`) }))
  state.quotes = quotes.map(q => ({ id: q.id, engagementId: q.engagement_id || undefined, code: editableDocumentNumber(q.code), notes:q.terms||"", sections: q.sections || [], leadId: q.lead_id || "", title: q.title, version: q.version, previousVersionId: q.previous_version_id || undefined, status: quoteStatuses[q.status] || q.status, discount: Number(q.discount_percent), tax: Number(q.tax_percent), lines: (q.quote_lines || []).sort((a: { position: number }, b: { position: number }) => a.position - b.position).map((l: { id: string; chapter: string; title: string; quantity: number; unit: string; unit_cost: number; unit_price: number }) => ({ id: l.id, chapter: l.chapter || "", title: l.title, qty: Number(l.quantity), unit: l.unit, cost: Number(l.unit_cost), price: Number(l.unit_price), discount: Number((l as typeof l & { discount_percent?: number }).discount_percent || 0) })) }))
  state.jobs = jobs.filter(j => !worker || !j.archived_at).map(j => ({ id: j.id, engagementId: j.engagement_id || undefined, quoteId: j.quote_id || "", leadId: j.lead_id || "", linkedQuoteIds: (j.job_quote_links || []).map((link: { quote_id: string }) => link.quote_id), title: j.title, archived: Boolean(j.archived_at), status: jobStatuses[j.status] || j.status, progress: Number(j.progress), budget: Number((Array.isArray(j.job_financials) ? j.job_financials[0] : j.job_financials)?.budget || 0), plannedCost: Number((Array.isArray(j.job_financials) ? j.job_financials[0] : j.job_financials)?.planned_cost || 0), actualCost: 0, start: j.starts_on || "", end: j.ends_on || "", assignedEmployeeIds: (j.job_members || []).map((m: { employee_id: string }) => m.employee_id), tasks: (j.job_tasks || []).map((t: { id: string; title: string; done: boolean }) => ({ id: t.id, title: t.title, done: t.done })), entries: (j.job_entries || []).map((e: { id: string; kind: string; body: string; occurred_on: string }) => ({ id: e.id, kind: e.kind, text: e.body, date: e.occurred_on })) }))
  state.invoices = invoices.map(i => {
    const draft: InvoiceDraft = { notes:i.notes||"", leadId:i.lead_id||undefined,quoteId:i.quote_id||undefined,kind:i.kind==="incoming"?"incoming":"outgoing",supplierName:(Array.isArray(i.contacts)?i.contacts[0]:i.contacts)?.name||"", id: i.id, code: editableDocumentNumber(i.code), jobId: i.job_id || "", description: i.description || "", date: i.issued_on, due: i.due_on || i.issued_on, discount: Number(i.discount_percent || 0), lines: (i.invoice_lines || []).sort((a: { position: number }, b: { position: number }) => a.position - b.position).map((l: { id: string; title: string; quantity: number; unit?: string; unit_price: number; discount_percent?: number; tax_percent: number }) => ({ id: l.id, title: l.title, qty: Number(l.quantity), unit: l.unit || "ud", price: Number(l.unit_price), discount: Number(l.discount_percent || 0), tax: Number(l.tax_percent) })) }
    const totals = invoiceDraftTotals(draft)
    return { updatedAt:i.updated_at, notes:i.notes||"", leadId:i.lead_id||undefined,quoteId:i.quote_id||undefined,supplierName:draft.supplierName, id: i.id, code: editableDocumentNumber(i.code), jobId: i.job_id || "", type: i.kind === "incoming" ? "Recibida" as const : i.kind === "credit" ? "Rectificativa" as const : "Emitida" as const, base: totals.base, tax: totals.base ? totals.tax / totals.base * 100 : 0, total: totals.total, paid: (i.payments || []).reduce((sum: number, p: { amount: number }) => sum + Number(p.amount), 0), date: i.issued_on, due: draft.due, description: draft.description, status: i.status, draft }
  })
  state.events=events.map(e=>({id:e.id,title:e.title,leadId:e.lead_id||undefined,jobId:e.job_id||"",employeeId:e.employee_id||"",kind:e.kind,start:e.starts_at,end:e.ends_at,notes:e.notes,location:e.location,resource:e.resource_label||""}))
  const expenses = (results[9].data || []).map(row => ({
    id: row.id as string, jobId: row.job_id as string | null, title: row.title as string, summary: row.summary as string,
    net: row.net_amount == null ? null : Number(row.net_amount), gross: row.gross_amount == null ? null : Number(row.gross_amount),
    documentName: row.document_name as string | null, revision: row.revision as string,
  }))
  return { expenses, events:state.events, engagements: state.engagements, engagementFiles: state.engagementFiles, leads: state.leads, quotes: state.quotes, jobs: state.jobs, invoices: state.invoices, owners: profiles.map(p => ({ id: p.id as string, name: p.display_name as string })) }
}

export async function saveCRM(command: Command) {
  const session = await crmSession()
  const db = await createClient()
  if (["invoice.notes","client.update","quote.assign","event.save","event.delete","invoice.issue","invoice.discard","invoice.pay"].includes(command.type)) {
    let operation: string
    let args: Record<string, unknown>
    switch(command.type) {
      case "invoice.notes": operation="workspace_invoice_notes"; args={p_id:command.id,p_notes:command.notes}; break
      case "client.update": operation="workspace_client_update"; args={p_id:command.id,p_status:command.status,p_note:command.note||""}; break
      case "quote.assign": operation="workspace_quote_assign"; args={p_quote:command.id,p_lead:command.leadId}; break
      case "event.save": operation="workspace_event_save"; args={p_event:command.event}; break
      case "event.delete": operation="workspace_event_delete"; args={p_id:command.id}; break
      case "invoice.discard": operation="workspace_invoice_discard"; args={p_id:command.id}; break
      case "invoice.issue": operation="workspace_invoice_issue"; args={p_id:command.id}; break
      case "invoice.pay": operation="workspace_invoice_pay"; args={p_id:command.id,p_amount:command.amount,p_key:command.key||crypto.randomUUID()}; break
      default: throw new Error("Operación no válida")
    }
    const {error}=await db.rpc(operation,args)
    if(error?.code==="PGRST202" && command.type==="invoice.discard")throw new Error("Aplica la migración 202611260022_admin_roles_and_jobs.sql.")
    if(error?.code==="PGRST202")throw new Error(command.type==="invoice.notes"?"Aplica la migración 202611250018_invoice_notes.sql en Supabase.":"Aplica la migración 202611240016_client_workspace.sql en Supabase.")
    if(error?.code==="P0001")throw new Error(error.message)
    if(error)throw new Error("No se ha podido guardar el cambio. Revisa los datos y la conexión.")
  } else if (command.type === "invoice.delete") {
    const { error } = await db.rpc("delete_test_invoice", {
      p_id: command.id, p_updated_at: command.updatedAt, p_paid: command.paid,
      p_confirmation: command.confirmation,
    })
    if (error?.code === "PGRST202") return { error: "Falta aplicar 202612220025_delete_test_invoice.sql en Supabase." }
    if (error?.code === "P0001") return { error: error.message }
    if (error) return { error: "No se pudo eliminar la factura. Actualiza la ficha y revisa sus vínculos." }
  } else if (command.type === "job.assign" || command.type === "job.archive") {
    const result = command.type === "job.assign"
      ? await db.rpc("assign_job_team", { p_id: command.id, p_employees: command.assignedEmployeeIds, p_expected: command.expectedEmployeeIds || [] })
      : await db.rpc("manage_job_archive", { p_id: command.id, p_archive: command.archived })
    if (result.error) throw new Error(result.error.code === "PGRST202" ? "Aplica la migración 202611260022_admin_roles_and_jobs.sql." : result.error.message)
  } else if (command.type === "job.delete") {
    const { error } = await db.rpc("delete_empty_job", { p_id: command.id })
    if (error?.code === "PGRST202") throw new Error("Aplica la migración 202611260022_admin_roles_and_jobs.sql para habilitar el borrado protegido.")
    if (error?.code === "P0001") throw new Error(error.message)
    if (error?.code === "23503") throw new Error("No se ha eliminado nada: un registro de otra obra utiliza estos datos. Revisa esa vinculación antes de repetir la eliminación.")
    if (error) throw new Error("No se ha podido eliminar la obra. Comprueba la conexión y tus permisos.")
    await cleanupDeletedJobFiles()
  } else if (command.type === "quote.delete" || command.type === "lead.delete") {
    const { error } = await db.rpc(command.type === "quote.delete" ? "delete_quote" : "delete_client", { p_id: command.id })
    // Return expected errors as data so production builds keep the user-facing message.
    if (error?.code === "PGRST202") return { error: "Falta instalar la función de borrado en Supabase. Revisa las migraciones del CRM." }
    if (error?.code === "P0001") return { error: error.message }
    if (error?.code === "23503") return { error: command.type === "quote.delete"
      ? "Hay registros vinculados a este presupuesto. Revisa las facturas y obras asociadas."
      : "La ficha tiene registros vinculados. Revisa sus facturas, citas y documentos." }
    if (error) return { error: "No se pudo eliminar el registro. Comprueba la conexión y tus permisos." }
  } else if (command.type === "lead.create") {
    const name = text(command.name, "el nombre", 100)
    const email = command.email?.trim() || ""
    if (email.length>200) throw new Error("Revisa el correo.")
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Introduce un correo válido.")
    const { error } = await db.from("leads").insert({ name, email, phone:command.phone?.trim()?text(command.phone,"el teléfono",30):"", service:command.service?.trim()?text(command.service,"el servicio",100):"", message:command.message?.trim()?text(command.message,"la observación",2000):"", owner_id: session.userId, source: "manual", status: "new" })
    if (error) throw new Error("No se ha guardado el cliente. Comprueba la conexión y tus permisos.")
  } else if (command.type === "lead.update") {
    if (command.note && command.note.trim().length > 2000) throw new Error("La nota no puede superar los 2000 caracteres.")
    const status = Object.keys(statuses).find(k => statuses[k] === command.status)
    if (!status) throw new Error("La fase no es válida.")
    const { data: owners, error: ownerError } = await db.from("profiles").select("id,display_name").eq("active", true)
    if (ownerError) throw new Error("No se han podido consultar los responsables.")
    const owner = owners?.find(p => p.id === command.owner || p.display_name === command.owner)
    if (!owner && command.owner !== "Sin asignar") throw new Error("Selecciona un responsable válido.")
    const { data, error } = await db.from("leads").update({ status, owner_id: owner?.id || null }).eq("id", command.id).select("id").single()
    if (error || !data) throw new Error("No se ha actualizado la solicitud.")
    if (command.note?.trim()) {
      const { error: noteError } = await db.from("lead_notes").insert({ lead_id: command.id, body: text(command.note, "la nota", 2000), author_id: session.userId })
      if (noteError) throw new Error("La fase y el responsable se han guardado, pero no la nota. Vuelve a añadirla.")
    }
  } else if (command.type === "quote.create") {
    const { data: lead, error: leadError } = command.leadId ? await db.from("leads").select("id,contact_id").eq("id", command.leadId).single() : { data:null,error:null }
    if (command.leadId && (leadError || !lead)) throw new Error("No se ha encontrado el cliente.")
    if (command.engagementId) {
      const { data: engagement, error: engagementError } = await db.from("engagements").select("id,lead_id").eq("id", command.engagementId).single()
      if (engagementError || !engagement || engagement.lead_id !== lead?.id) throw new Error("El encargo seleccionado no pertenece a este cliente. Crea un presupuesto independiente o elige uno de sus encargos.")
    }
    const { error } = command.engagementId ? await db.rpc("create_engagement_quote", { p_lead:lead!.id, p_title:text(command.title, "el nombre del proyecto",150),p_code:requireDocumentNumber(command.code),p_engagement:command.engagementId }) : await db.rpc("workspace_quote_create", {p_lead:lead?.id||null,p_title:text(command.title,"el nombre del trabajo",150),p_code:requireDocumentNumber(command.code)})
    if (error?.code === "23505") throw new Error("Ya existe un presupuesto con ese número.")
    if (error?.code === "PGRST202") throw new Error("Aplica la migración 202611240016_client_workspace.sql en Supabase para crear presupuestos independientes.")
    if (error?.code === "P0001") throw new Error(error.message)
    if (error?.code === "23503") throw new Error("El cliente o el encargo ya no existe. Recarga la página y vuelve a seleccionarlo.")
    if (error) throw new Error("No se ha podido crear el presupuesto.")
  } else if (command.type === "engagement.create") {
    const { error } = await db.from("engagements").insert({ lead_id:command.leadId,title:text(command.title,"el nombre del encargo",150) })
    if (error) throw new Error("No se ha podido crear el encargo.")
  } else if (command.type === "quote.number") {
    const { error } = await db.rpc("workspace_quote_header",{p_id:command.id,p_code:requireDocumentNumber(command.code),p_notes:command.notes||""})
    if (error?.code === "23505") throw new Error("Ya existe un presupuesto con ese número.")
    if (error?.code === "PGRST202") throw new Error("Aplica la migración 202611250017_quote_notes_invoice_payments.sql en Supabase.")
    if (error) throw new Error("No se ha guardado el número y las observaciones.")
  } else if (command.type === "quote.save" || command.type === "quote.accept") {
    let quote = command.type === "quote.save" ? command.quote : command.quote
    if (!quote && command.type === "quote.accept") {
      quote = (await loadCRM(["quotes"])).quotes.find(q => q.id === command.id)
    }
    if (!quote || (command.type === "quote.accept" && quote.id !== command.id)) throw new Error("No se ha encontrado el presupuesto.")
    requireDocumentNumber(quote.code)
    if ((quote.notes||"").length>5000) throw new Error("Las observaciones no pueden superar los 5000 caracteres.")
    if (quote.sections) {
      if (!Array.isArray(quote.sections) || quote.sections.length>200 || new Set(quote.sections.map(s=>s.id)).size!==quote.sections.length) throw new Error("Revisa las secciones del presupuesto.")
      for (const section of quote.sections) { text(section.id,"el identificador de sección",150); text(section.title,"el título de sección",150) }
    }
    if (!quote.lines.length || quote.lines.length > 500) throw new Error("Añade entre 1 y 500 partidas.")
    text(quote.title, "el nombre del proyecto", 150)
    if (![quote.discount, quote.tax].every(v => Number.isFinite(v) && v >= 0 && v <= 100)) throw new Error("Revisa el descuento y el impuesto.")
    for (const line of quote.lines) {
      if (!Number.isFinite(line.discount ?? 0) || (line.discount ?? 0) < 0 || (line.discount ?? 0) > 100) throw new Error("El descuento de cada partida debe estar entre 0 y 100 %.")
      text(line.title, "la descripción", 2000)
      text(line.unit, "la unidad", 30)
      if (!Number.isFinite(line.qty) || line.qty <= 0 || ![line.cost, line.price].every(v => Number.isFinite(v) && v >= 0)) throw new Error("Revisa las cantidades y los precios de las partidas.")
    }
    const { error } = await db.rpc("workspace_save_quote", { p_quote: quote, p_accept: command.type === "quote.accept" })
    if (error?.code === "23505") throw new Error("Ya existe un presupuesto con ese número.")
    if (error?.code === "PGRST202") throw new Error("Aplica la migración 202611250017_quote_notes_invoice_payments.sql en Supabase para guardar presupuestos y observaciones.")
    if (error) throw new Error("No se ha guardado el presupuesto. Comprueba que no esté ya aceptado y revisa las partidas.")
  } else if (command.type === "invoice.save") {
    const draft = command.draft
    requireDocumentNumber(draft.code)
    text(draft.description, "el concepto", 200)
    if ((draft.notes||"").length>5000) throw new Error("Las observaciones no pueden superar los 5000 caracteres.")
    if (!draft.lines.length || draft.lines.length > 500) throw new Error("Añade entre 1 y 500 partidas.")
    if (!Number.isFinite(draft.discount) || draft.discount < 0 || draft.discount > 100) throw new Error("Revisa el descuento general.")
    for (const line of draft.lines) {
      text(line.title, "la descripción", 2000)
      text(line.unit, "la unidad", 30)
      if (!Number.isFinite(line.qty) || line.qty <= 0 || !Number.isFinite(line.price) || line.price < 0 || ![line.discount, line.tax].every(n => Number.isFinite(n) && n >= 0 && n <= 100)) throw new Error("Revisa las cantidades, precios, descuentos e impuestos.")
    }
    const { error } = await db.rpc("workspace_invoice_save_with_notes", { p_draft: draft })
    if (error?.code === "23505") throw new Error("Ya existe una factura con ese número.")
    if (error?.code === "PGRST202") throw new Error("Aplica la migración 202611250018_invoice_notes.sql en Supabase para guardar facturas y observaciones.")
    if (error) throw new Error("No se ha guardado la factura. Comprueba los datos y que no tenga cobros registrados.")
  } else if (command.type === "job.create") {
    const title = text(command.title, "el nombre de la obra", 200)
    const { error } = await db.from("jobs").upsert(
      { id: command.id, code: `OB-${command.id}`, title },
      { onConflict: "id", ignoreDuplicates: true },
    )
    if (error) throw new Error("No se ha podido crear la obra.")
  } else if (command.type === "job.link") {
    const { error } = await db.rpc("workspace_job_link", {
      p_job: command.jobId, p_kind: command.kind, p_record: command.recordId || null, p_link: command.link,
    })
    if (error) throw new Error(error.code === "P0001" ? error.message : "No se ha podido actualizar el vínculo.")
  } else if (command.type === "job.convert") {
    const { error } = await db.rpc("convert_quote_to_job", { p_quote_id: command.quoteId })
    if (error?.code === "PGRST202") throw new Error("Falta aplicar la actualización 202611230007_convert_quote_to_job.sql en Supabase.")
    if (error) throw new Error("No se ha podido crear la obra. Comprueba que el presupuesto esté aceptado y tenga un importe positivo.")
  } else if (command.type === "job.progress") {
    const status = ({ "Planificación": "planning", "En curso": "active", "Pausada": "paused", "Entregada": "delivered" } as Record<string, string>)[command.status]
    if (!status || !Number.isFinite(command.progress) || command.progress < 0 || command.progress > 100) throw new Error("Revisa el estado y el avance de la obra.")
    const { data, error } = await db.from("jobs").update({ status, progress: command.progress }).eq("id", command.id).select("id").single()
    if (error || !data) throw new Error("No se ha podido actualizar el avance de la obra.")
  } else if (command.type === "job.entry") {
    const { error } = await db.from("job_entries").insert({ job_id: command.id, kind: text(command.kind, "el tipo de registro", 100), body: text(command.text, "el detalle", 2000), author_id: session.userId })
    if (error) throw new Error("No se ha podido guardar el registro de obra.")
  } else if (command.type === "task.toggle") {
    const { data: task, error: readError } = await db.from("job_tasks").select("done").eq("id", command.id).eq("job_id", command.jobId).single()
    if (readError || !task) throw new Error("No se ha encontrado la tarea de la obra.")
    const { data, error } = await db.from("job_tasks").update({ done: !task.done }).eq("id", command.id).eq("job_id", command.jobId).eq("done", task.done).select("id").single()
    if (error || !data) throw new Error("La tarea ha cambiado. Actualiza la página e inténtalo de nuevo.")
  } else {
    throw new Error("Esta operación todavía no está conectada a la base de datos.")
  }
  return true
}
