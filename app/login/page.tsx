import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getPrivateSession } from "@/lib/auth/session"
import { PrivateLogin } from "@/components/company/private-login"
export const metadata: Metadata = { title: "Área privada · Projectes Germans Moyà" }
export default async function LoginPage() {
  if (await getPrivateSession()) redirect("/admin")
  return <PrivateLogin />
}
