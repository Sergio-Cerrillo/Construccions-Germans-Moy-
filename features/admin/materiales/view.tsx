"use client"

import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { matches, options } from "@/features/admin/shared/state/admin-context"
import { dateES, euro } from "@/features/admin/shared/state/model"
import { Badge } from "@/features/admin/shared/ui/badge"
import { Panel } from "@/features/admin/shared/ui/panel"
import { Stat } from "@/features/admin/shared/ui/stat"
import { Table } from "@/features/admin/shared/ui/table"

export function MaterialsView() {
  const a = useActions()
  const materials = a.state.materials.filter(
    (m) =>
      matches(a.search, m.name, m.warehouse) &&
      (!a.statusFilter ||
        matches(a.statusFilter, m.stock < m.min ? "Stock bajo" : "Disponible")),
  )
  return (
    <>
      <div className="a-stats">
        <Stat
          title="Referencias"
          value={materials.length}
          detail="Catálogo local"
        />
        <Stat
          title="Alertas de stock"
          value={materials.filter((m) => m.stock < m.min).length}
          detail="Por debajo del mínimo"
        />
        <Stat
          title="Recursos"
          value={a.state.equipment.length}
          detail="Herramientas, vehículos y maquinaria"
        />
        <Stat
          title="Movimientos"
          value={a.state.movements.length}
          detail="Recepciones y ajustes registrados"
        />
      </div>
      <Panel title="Materiales y almacenes">
        <Table
          label="Existencias de materiales"
          headings={[
            "Material",
            "Almacén",
            "Stock / Mínimo",
            "Estado",
            "Coste unitario",
            "Acción",
          ]}
          rows={materials.map((m) => [
            m.name,
            m.warehouse,
            `${m.stock} / ${m.min} ${m.unit}`,
            <Badge tone={m.stock < m.min ? "warning" : ""} key={m.id}>
              {m.stock < m.min ? "Stock bajo" : "Disponible"}
            </Badge>,
            euro(m.cost),
            <button
              key={m.id}
              className="a-link"
              onClick={() =>
                a.edit({
                  title: "Movimiento de almacén",
                  description:
                    "Ajuste local de existencias. Para imputar compras a una obra, usa una recepción de pedido.",
                  fields: [
                    {
                      name: "qty",
                      label: "Cantidad (+ entrada / − salida)",
                      type: "number",
                      step: ".01",
                      value: 1,
                    },
                    {
                      name: "reason",
                      label: "Motivo",
                      value: "Ajuste de stock",
                    },
                  ],
                  onSubmit: (v) =>
                    a.dispatch({
                      type: "material.move",
                      id: m.id,
                      qty: Number(v.qty),
                      reason: v.reason,
                    }),
                })
              }
            >
              Registrar movimiento
            </button>,
          ])}
        />
      </Panel>
      <Panel title="Herramientas, vehículos y maquinaria">
        <Table
          label="Disponibilidad de equipos"
          headings={[
            "Recurso",
            "Disponibilidad",
            "Próximo mantenimiento",
            "Acción",
          ]}
          rows={a.state.equipment
            .filter((e) => matches(a.search, e.name, e.status))
            .map((e) => [
              e.name,
              <Badge key={e.id}>{e.status}</Badge>,
              dateES(e.maintenance),
              <button
                className="a-link"
                key={e.id}
                onClick={() =>
                  a.edit({
                    title: "Disponibilidad y mantenimiento",
                    fields: [
                      {
                        name: "status",
                        label: "Disponibilidad",
                        value: e.status,
                        options: options([
                          "Disponible",
                          "En Casa Olivera",
                          "En Casa Patio",
                          "En mantenimiento",
                        ]),
                      },
                      {
                        name: "maintenance",
                        label: "Próxima revisión",
                        type: "date",
                        value: e.maintenance,
                      },
                    ],
                    onSubmit: (v) =>
                      a.dispatch({
                        type: "equipment.save",
                        id: e.id,
                        status: v.status,
                        maintenance: v.maintenance,
                      }),
                  })
                }
              >
                Actualizar
              </button>,
            ])}
        />
      </Panel>
      <Panel title="Historial de movimientos">
        <Table
          label="Movimientos de stock"
          headings={["Fecha", "Material", "Cantidad", "Motivo"]}
          rows={a.state.movements
            .filter(
              (m) =>
                matches(a.search, m.reason) &&
                (!a.jobFilter ||
                  m.reason.includes(
                    a.state.jobs.find((j) => j.id === a.jobFilter)?.title ||
                      "__",
                  )),
            )
            .map((m) => [
              dateES(m.date),
              a.state.materials.find((mat) => mat.id === m.materialId)?.name,
              m.qty,
              m.reason,
            ])}
        />
      </Panel>
    </>
  )
}
