"use client"

import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { Panel } from "@/features/admin/shared/ui/panel"

export function SettingsView() {
  const a = useActions()
  return <Panel title="Acceso y permisos"><p>Tu perfil: {a.role}.</p></Panel>
}
