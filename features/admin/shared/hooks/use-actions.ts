"use client"

import { selectedOptions, useAdmin } from "@/features/admin/shared/state/admin-context"
import { type Field } from "@/features/admin/shared/ui/editor-dialog"

export function useActions() {
  const a = useAdmin()
  const jobs = a.state.jobs
  const jobField: Field = {
    name: "jobId",
    label: "Obra vinculada",
    options: selectedOptions(jobs),
    value: a.jobFilter || jobs[0]?.id,
  }
  const confirm = (
    title: string,
    description: string,
    action: () => boolean | Promise<boolean>,
    submit = "Confirmar simulación",
  ) => a.edit({ title, description, fields: [], submit, onSubmit: action })
  const invoice = (jobId?: string) => a.openInvoice(jobId || a.jobFilter || jobs[0]?.id)
  const report = (jobId?: string) =>
    a.edit({
      title: "Registrar parte de obra",
      fields: [
        { ...jobField, value: jobId || jobField.value },
        {
          name: "hours",
          label: "Horas totales",
          type: "number",
          value: 8,
          min: 0.25,
          max: 16,
          step: ".25",
        },
        {
          name: "overtime",
          label: "De ellas, horas extra",
          type: "number",
          value: 0,
          min: 0,
          max: 16,
          step: ".25",
        },
        {
          name: "allowance",
          label: "Dietas (€)",
          type: "number",
          value: 12,
          min: 0,
          max: 200,
          step: ".01",
        },
        {
          name: "text",
          label: "Trabajo realizado",
          type: "textarea",
          value: "Colocación de pavimento.",
        },
        {
          name: "incident",
          label: "Incidencia / observación",
          type: "textarea",
          required: false,
        },
      ],
      onSubmit: (v) =>
        a.dispatch({
          type: "report.create",
          jobId: v.jobId,
          hours: Number(v.hours),
          overtime: Number(v.overtime),
          allowance: Number(v.allowance),
          text: v.text,
          incident: v.incident,
        }),
    })
  const absence = () => a.nav("Personal", "Mis solicitudes")
  return {
    ...a,
    jobs,
    jobField,
    confirm,
    invoice,
    report,
    absence,
    admin: a.role === "Dirección" || a.role === "Administración",
    manager: a.role !== "Operario",
  }
}
