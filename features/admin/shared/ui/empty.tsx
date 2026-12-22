"use client"

import { type ReactNode } from "react"

export function Empty({
  children = "No hay registros con estos filtros.",
}: {
  children?: ReactNode
}) {
  return <div className="a-empty">{children}</div>
}
