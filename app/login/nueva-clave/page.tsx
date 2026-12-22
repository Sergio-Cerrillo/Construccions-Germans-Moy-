import { redirect } from "next/navigation"
import { getPrivateSession } from "@/lib/auth/session"
import { RecoveryForm } from "../recovery-form"

export default async function ChangePassword() {
  if (!await getPrivateSession()) redirect("/login/recuperar?error=enlace")
  return <RecoveryForm change />
}
