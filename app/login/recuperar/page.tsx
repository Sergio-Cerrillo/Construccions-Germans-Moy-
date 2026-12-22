import { RecoveryForm } from "../recovery-form"

export default async function Recover({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return <RecoveryForm invalid={(await searchParams).error === "enlace"} />
}
