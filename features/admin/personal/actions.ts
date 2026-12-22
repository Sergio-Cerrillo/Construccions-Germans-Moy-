"use server"
import { getPrivateSession } from "@/lib/auth/session"
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin"
import { revalidatePath } from "next/cache"
export async function createWorker(form: FormData) {
  const session = await getPrivateSession()
  if (!session || session.role !== "Dirección") return { error: "No tienes permiso para crear trabajadores." }
  if (!hasAdminKey()) return { error: "Falta configurar la clave privada de Supabase en el servidor." }
  const name = String(form.get("name") || "").trim()
  const email = String(form.get("email") || "").trim().toLowerCase()
  const password = String(form.get("password") || "")
  const title = String(form.get("title") || "").trim()
  if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length < 12 || password.length > 128 || title.length > 120) return { error: "Revisa los campos. La contraseña debe tener entre 12 y 128 caracteres." }
  const admin = createAdminClient()
  // Verificar la migración antes de crear una cuenta de Auth.
  const { error: check } = await admin.rpc("provision_worker", { actor: session.userId, user_id: null, worker_name: "", job_title: "" })
  if (!check || !check.message.includes("Nombre inválido")) return { error: "No se puede preparar el alta. Comprueba los permisos y aplica la migración 202611230005_worker_fields.sql." }
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error || !data.user) return { error: "No se ha podido crear la cuenta. Comprueba el correo y si ya existe un usuario." }
  const { error: profileError } = await admin.rpc("provision_worker", { actor: session.userId, user_id: data.user.id, worker_name: name, job_title: title })
  if (profileError) {
    const { error: cleanupError } = await admin.auth.admin.deleteUser(data.user.id)
    return { error: cleanupError ? "El alta no se ha completado. Hay una cuenta sin acceso pendiente de revisar en Supabase Auth." : "No se ha podido guardar la ficha. Se ha cancelado la creación de la cuenta." }
  }
  revalidatePath("/admin")
  return { success: "Trabajador creado. Ya puede acceder con su correo y contraseña." }
}
