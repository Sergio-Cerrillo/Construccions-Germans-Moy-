import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { isSupabaseConfigured } from "@/lib/supabase/config"

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code")
  if (code && isSupabaseConfigured()) {
    const db = await createClient()
    const { error } = await db.auth.exchangeCodeForSession(code)
    if (!error) redirect("/login/nueva-clave")
  }
  redirect("/login/recuperar?error=enlace")
}
