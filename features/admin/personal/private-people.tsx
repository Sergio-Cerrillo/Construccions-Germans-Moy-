"use client"
import { toast } from "@/components/ui/toast"
import { createWorker } from "@/features/admin/personal/actions"
import { matches, useAdmin } from "@/features/admin/shared/state/admin-context"
import { Panel } from "@/features/admin/shared/ui/panel"
import { Table } from "@/features/admin/shared/ui/table"
import { useRouter } from "next/navigation"
import { useRef, useState, type FormEvent } from "react"
import type { PrivateEmployee } from "./types"

export function PrivatePeople({ employees, canCreate, configured, loadError, formOnly=false, onCreated }: { employees: PrivateEmployee[]; canCreate: boolean; configured: boolean; loadError: boolean; formOnly?:boolean; onCreated?:()=>void }) {
  const router = useRouter()
  const { search } = useAdmin()
  const formRef = useRef<HTMLFormElement>(null)
  const [open, setOpen] = useState(formOnly)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setPending(true); setMessage("")
    try {
      const result = await createWorker(data)
      setMessage(result.error || "")
      if (result.success) { if (!onCreated) toast.success(result.success); formRef.current?.reset(); setOpen(false); router.refresh(); onCreated?.() }
    } catch { setMessage("No se puede conectar. Comprueba el listado antes de repetir el alta.") }
    finally { setPending(false) }
  }
  return <>
    {!formOnly&&<Panel title="Personal" subtitle="Fichas de trabajadores y acceso al área privada" action={canCreate ? <button className="a-button" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Cerrar formulario" : "Crear trabajador"}</button> : undefined}>
      {loadError ? <p role="alert">No se ha podido cargar el personal. Vuelve a intentarlo.</p> : <Table label="Personal de la empresa" headings={["Nombre", "Puesto", "Estado", "Acceso"]} rows={employees.filter(e => matches(search, e.name, e.title)).map(e => [e.name, e.title || "—", e.active ? "Activo" : "Inactivo", e.profile_id ? "Cuenta vinculada" : "Sin cuenta"])} />}
    </Panel>}
    {message && <p className="a-note" role="alert">{message}</p>}
    {open && canCreate && <Panel title="Crear trabajador" subtitle="Se creará su ficha y una cuenta con rol Trabajador. Comparte las credenciales con la persona por un canal privado.">
      {!configured && <p role="alert" className="a-note">El alta requiere configurar SUPABASE_SECRET_KEY en el servidor. No introduzcas esa clave en este formulario.</p>}
      <form ref={formRef} onSubmit={submit} className="private-login-form">
        <label htmlFor="worker-name">Nombre completo</label><input id="worker-name" name="name" required minLength={2} maxLength={120} autoComplete="name" />
        <label htmlFor="worker-email">Correo de acceso</label><input id="worker-email" name="email" type="email" required maxLength={254} autoComplete="off" />
        <label htmlFor="worker-password">Contraseña (mínimo 12 caracteres)</label><input id="worker-password" name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" />
        <label htmlFor="worker-title">Puesto</label><input id="worker-title" name="title" maxLength={120} placeholder="Por ejemplo, albañil" />
        <p className="a-note">Rol de acceso: Trabajador. No se envía ningún correo automáticamente.</p>
        <button className="a-button" disabled={pending || !configured} type="submit">{pending ? "Creando trabajador…" : "Crear ficha y cuenta"}</button>
      </form>
    </Panel>}
  </>
}
