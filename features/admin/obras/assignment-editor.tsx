"use client"

import type { Job } from "@/features/admin/obras/types"
import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { useState } from "react"

export function AssignmentEditor({ job }: { job: Job }) {
  const a = useActions()
  const [assignedEmployeeIds, setAssignedEmployeeIds] = useState(job.assignedEmployeeIds)
  const [saving, setSaving] = useState(false)
  const employees = a.employees.filter(e => e.active || job.assignedEmployeeIds.includes(e.id))
  return (
    <div>
      <p>
        Selecciona las personas que trabajarán en esta obra.
      </p>
      <div className="a-assignment-list">
        {employees.map((e) => (
          <label key={e.id}>
            <input
              type="checkbox"
              disabled={saving}
              checked={assignedEmployeeIds.includes(e.id)}
              onChange={(event) =>
                setAssignedEmployeeIds(
                  event.target.checked
                    ? [...assignedEmployeeIds, e.id]
                    : assignedEmployeeIds.filter((x) => x !== e.id),
                )
              }
            />
            <span>
              <strong>{e.name}</strong>
              <small>
                {e.title}
              </small>
            </span>
          </label>
        ))}
      </div>
      <button
        className="a-button"
        disabled={saving}
        onClick={async () => {
          setSaving(true)
          try {
            await a.dispatch({ type: "job.assign", id: job.id, assignedEmployeeIds, expectedEmployeeIds: job.assignedEmployeeIds })
          } finally {
            setSaving(false)
          }
        }}
      >
        Guardar equipo asignado
      </button>
    </div>
  )
}
