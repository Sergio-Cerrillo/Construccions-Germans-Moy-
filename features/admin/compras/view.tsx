"use client"

import { ArrowUpRight } from "lucide-react"
import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { matches, selectedOptions } from "@/features/admin/shared/state/admin-context"
import { euro } from "@/features/admin/shared/state/model"
import { Badge } from "@/features/admin/shared/ui/badge"
import { Panel } from "@/features/admin/shared/ui/panel"
import { Table } from "@/features/admin/shared/ui/table"

export function PurchasesView() {
  const a = useActions()
  const create = () =>
    a.edit({
      title: "Nuevo pedido para una obra",
      fields: [
        a.jobField,
        {
          name: "supplier",
          label: "Proveedor / subcontrata",
          value: "",
        },
        {
          name: "materialId",
          label: "Material",
          options: selectedOptions(a.state.materials),
        },
        {
          name: "qty",
          label: "Cantidad",
          type: "number",
          min: 0.01,
          step: ".01",
          value: "",
        },
        {
          name: "unitCost",
          label: "Coste por unidad (€)",
          type: "number",
          min: 0.01,
          step: ".01",
          value: "",
        },
      ],
      onSubmit: (v) =>
        a.dispatch({
          type: "purchase.create",
          jobId: v.jobId,
          supplier: v.supplier,
          materialId: v.materialId,
          qty: Number(v.qty),
          unitCost: Number(v.unitCost),
        }),
    })
  const rows = a.state.purchases.filter(
    (p) =>
      (!a.jobFilter || p.jobId === a.jobFilter) &&
      matches(
        a.search,
        p.id,
        p.supplier,
        a.state.materials.find((m) => m.id === p.materialId)?.name,
      ) &&
      matches(
        a.statusFilter,
        p.received === p.qty
          ? "Completo"
          : p.received
            ? "Parcial"
            : "Pendiente",
      ),
  )
  return (
    <>
      <div className="a-toolbar">
        <p>Pedidos, albaranes y costes imputados</p>
        {a.admin && (
          <button className="a-button" onClick={() => create()}>
            + Nuevo pedido
          </button>
        )}
      </div>
      <Panel title="Pedidos vinculados a obras">
        <Table
          label="Pedidos y recepciones"
          headings={[
            "Pedido / Proveedor",
            "Obra / Material",
            "Pedido / Recibido",
            "Estado",
            "Coste imputado",
            "Acciones",
          ]}
          rows={rows.map((p) => [
            <span key={p.id}>
              <strong>{p.id}</strong>
              <small>{p.supplier}</small>
            </span>,
            <span key={p.id}>
              {a.state.jobs.find((j) => j.id === p.jobId)?.title}
              <small>
                {a.state.materials.find((m) => m.id === p.materialId)?.name}
              </small>
            </span>,
            `${p.qty} / ${p.received} ${a.state.materials.find((m) => m.id === p.materialId)?.unit}`,
            <Badge key={p.id}>
              {p.received === p.qty
                ? "Completo"
                : p.received
                  ? "Parcial"
                  : "Pendiente"}
            </Badge>,
            euro(p.received * p.unitCost),
            <div className="a-table-actions" key={p.id}>
              {p.received < p.qty && (
                <button
                  className="a-link"
                  onClick={() =>
                    a.edit({
                      title: "Registrar recepción parcial o completa",
                      description:
                        "Esta recepción crea un albarán local, aumenta el stock y añade el coste recibido a la obra. La misma cantidad no se puede recibir dos veces.",
                      fields: [
                        {
                          name: "qty",
                          label: "Unidades recibidas ahora",
                          type: "number",
                          min: 0.01,
                          max: p.qty - p.received,
                          step: ".01",
                          value: Math.min(10, p.qty - p.received),
                        },
                      ],
                      onSubmit: (v) =>
                        a.dispatch({
                          type: "purchase.receive",
                          id: p.id,
                          qty: Number(v.qty),
                        }),
                    })
                  }
                >
                  Recibir material
                </button>
              )}
              <button
                className="a-link"
                onClick={() =>
                  a.confirm(
                    `Albarán · ${p.id}`,
                    `${p.supplier}. Recibido: ${p.received} de ${p.qty}. Coste imputado: ${euro(p.received * p.unitCost)}. Documento sin validez comercial.`,
                    () => true,
                    "Cerrar albarán",
                  )
                }
              >
                Ver albarán
              </button>
              <button
                className="a-link"
                onClick={() => a.nav("Obras", "", p.jobId)}
              >
                Ver coste en obra <ArrowUpRight aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} />
              </button>
            </div>,
          ])}
        />
      </Panel>

    </>
  )
}
