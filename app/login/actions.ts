"use server"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { isSupabaseConfigured } from "@/lib/supabase/config"
import { getPrivateSession } from "@/lib/auth/session"

export async function signIn(_: { error: string }, form: FormData) {
  const email = String(form.get("email") || "").trim()
  const password = String(form.get("password") || "")
  if (!email || !password) return { error: "Introduce tu correo y contraseña." }
  if (!isSupabaseConfigured()) return { error: "El acceso privado todavía no está configurado. Contacta con administración." }
  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { error: "No se ha podido acceder. Comprueba tu correo y contraseña." }
    if (!await getPrivateSession()) {
      await supabase.auth.signOut()
      return { error: "Tu cuenta no tiene un perfil activo. Contacta con administración." }
    }
  } catch {
    return { error: "No se puede conectar en este momento. Inténtalo de nuevo." }
  }
  redirect("/admin")
}
export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect("/login")
}
