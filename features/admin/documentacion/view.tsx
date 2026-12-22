"use client"

import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { matches, options } from "@/features/admin/shared/state/admin-context"
import { dateES, MY_EMPLOYEE, nextMonthDate } from "@/features/admin/shared/state/model"
import { Badge } from "@/features/admin/shared/ui/badge"
import { Panel } from "@/features/admin/shared/ui/panel"
import { Table } from "@/features/admin/shared/ui/table"
import { useState } from "react"

export function DocumentsView() {
  const a = useActions()
  const [category, setCategory] = useState("Todas")
  const docs = a.state.documents.filter(
    (d) =>
      a.jobs.some((j) => j.id === d.jobId) &&
      (!a.jobFilter || d.jobId === a.jobFilter) &&
      (category === "Todas" || d.category === category) &&
      matches(a.search, d.name, d.category) &&
      (!a.statusFilter ||
        (a.statusFilter === "Caducidad"
          ? d.expires <= nextMonthDate()
          : matches(a.statusFilter, d.category))),
  )
  return (
    <>
      <div className="a-toolbar">
        <label>
          Clasificación
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {[
              "Todas",
              "Planos",
              "Contratos",
              "Licencias",
              "Fotos",
              "Actas",
              "Prevención",
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {a.manager && (
          <button
            className="a-button"
            onClick={() =>
              a.edit({
                title: "Añadir documento",
                description:
                  "Archivo opcional, guardado localmente. Solo imágenes o PDF de hasta 1 MB. No subas documentación personal real.",
                fields: [
                  a.jobField,
                  {
                    name: "name",
                    label: "Nombre",
                    value: "Documento",
                  },
                  {
                    name: "category",
                    label: "Clasificación",
                    options: options([
                      "Planos",
                      "Contratos",
                      "Licencias",
                      "Fotos",
                      "Actas",
                      "Prevención",
                    ]),
                  },
                  {
                    name: "version",
                    label: "Versión",
                    type: "number",
                    min: 1,
                    value: 1,
                  },
                  {
                    name: "expires",
                    label: "Caducidad",
                    type: "date",
                    value: "2027-11-09",
                  },
                  {
                    name: "data",
                    label: "Adjunto local opcional",
                    type: "file",
                    required: false,
                  },
                ],
                onSubmit: (v) =>
                  a.dispatch({
                    type: "document.add",
                    doc: {
                      jobId: v.jobId,
                      name: v.name,
                      category: v.category,
                      version: Number(v.version),
                      expires: v.expires,
                      data: v.data || undefined,
                    },
                  }),
              })
            }
          >
            + Añadir documento / versión
          </button>
        )}
      </div>
      <div className="a-alert">
        Documentos. Las fechas y alertas no acreditan cumplimiento
        preventivo ni permisos de obra.
      </div>
      <Panel
        title="Archivo de obra"
        subtitle="Clasificación, versiones y vencimientos"
      >
        <Table
          label="Documentos"
          headings={[
            "Documento",
            "Clasificación",
            "Obra",
            "Versión",
            "Caducidad",
            "Acción",
          ]}
          rows={docs.map((d) => [
            d.name,
            d.category,
            a.state.jobs.find((j) => j.id === d.jobId)?.title,
            `v${d.version}`,
            <span key={d.id}>
              {dateES(d.expires)}
              {d.expires <= nextMonthDate() && (
                <Badge tone="warning">Revisar</Badge>
              )}
            </span>,
            <button
              className="a-link"
              key={d.id}
              onClick={() => a.print({ kind: "document", value: d })}
            >
              Abrir documento
            </button>,
          ])}
        />
      </Panel>
      <Panel title="Prevención y formación">
        <Table
          label="Vencimientos de formación"
          headings={[
            "Persona",
            "Formación hasta",
          ]}
          rows={a.state.employees
            .filter((e) => a.role !== "Operario" || e.id === MY_EMPLOYEE)
            .filter((e) => matches(a.search, e.name))
            .map((e) => [e.name, dateES(e.trainingExpiry)])}
        />
      </Panel>
    </>
  )
}
