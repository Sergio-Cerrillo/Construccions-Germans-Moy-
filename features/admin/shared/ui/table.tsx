"use client"

import { Empty } from "@/features/admin/shared/ui/empty"
import { type ReactNode } from "react"

export function Table({
  headings,
  rows,
  label,
}: {
  headings: string[]
  rows: ReactNode[][]
  label: string
}) {
  return rows.length ? (
    <div className="a-table-wrap">
      <table aria-label={label}>
        <thead>
          <tr>
            {headings.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty />
  )
}
