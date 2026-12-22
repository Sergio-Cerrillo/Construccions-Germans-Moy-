import { LaborProvider } from "@/features/admin/laboral/provider"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getPrivateSession } from "@/lib/auth/session"
import { AdminShell } from "@/features/admin/shell/admin-shell"
import { createClient } from "@/lib/supabase/server"
import { hasAdminKey } from "@/lib/supabase/admin"
import { DemoProvider } from "@/features/admin/shared/state/provider"
export const metadata: Metadata = { title: "Área privada · Germans Moya" }
export default async function AdminPage() {
  const session = await getPrivateSession()
  if (!session) redirect("/login")
  const supabase = await createClient()
  const { data: employees, error } = await supabase.from("employees").select("id,name,title,active,profile_id").order("name")
  return <DemoProvider authorizedRole={session.role}><LaborProvider><AdminShell authorizedRole={session.role} displayName={session.name} employees={employees || []} peopleLoadError={Boolean(error)} workerCreationConfigured={hasAdminKey()} /></LaborProvider></DemoProvider>
}
