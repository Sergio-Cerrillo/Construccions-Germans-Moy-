import "server-only"
import { createClient } from "@/lib/supabase/server"
import { isSupabaseConfigured } from "@/lib/supabase/config"
export type PrivateRole = "Dirección" | "Operario"

const roleMap: Record<string, PrivateRole> = { director: "Dirección", admin: "Dirección", site_manager: "Operario", worker: "Operario" }
export async function getPrivateSession() {
  if (!isSupabaseConfigured()) return null
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return null
  const { data: profile } = await supabase.from("profiles").select("display_name, role, active").eq("id", user.id).single()
  if (!profile?.active || !Object.hasOwn(roleMap, profile.role)) return null
  return { userId: user.id, role: roleMap[profile.role], name: profile.display_name as string }
}
