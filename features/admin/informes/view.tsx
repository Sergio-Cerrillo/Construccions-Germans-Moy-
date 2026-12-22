"use client"

import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { matches } from "@/features/admin/shared/state/admin-context"
import { dateES, euro, finances, invoiceBalance, invoiceTotal } from "@/features/admin/shared/state/model"
import { Panel } from "@/features/admin/shared/ui/panel"
import { Stat } from "@/features/admin/shared/ui/stat"
import { Table } from "@/features/admin/shared/ui/table"
import { downloadCSV } from "@/features/admin/shared/utils/download-csv"
import { ArrowDownToLine } from "lucide-react"
import { useState } from "react"

export function ReportsView() {
  const a = useActions()
  const [from, setFrom] = useState("2026-01-01")
  const [to, setTo] = useState("2027-12-31")
  const invoices = a.state.invoices.filter(
    (i) =>
      (!a.jobFilter || i.jobId === a.jobFilter) &&
      i.date >= from &&
      i.date <= to &&
      matches(a.search, i.id, i.description),
  )
  const reports = a.state.reports.filter(
    (r) =>
      (!a.jobFilter || r.jobId === a.jobFilter) &&
      r.date >= from &&
      r.date <= to,
  )
  const purchases = a.state.purchases.filter(
    (p) =>
      (!a.jobFilter || p.jobId === a.jobFilter) &&
      p.date >= from &&
      p.date <= to,
  )
  const ledger = a.state.transactions.filter(
    (t) =>
      (!a.jobFilter || t.jobId === a.jobFilter) &&
      t.date >= from &&
      t.date <= to &&
      matches(
        a.search,
        t.reference,
        a.state.jobs.find((j) => j.id === t.jobId)?.title,
      ),
  )
  const issued = invoices.filter((i) => i.type !== "Recibida")
  const sales = issued.reduce((n, i) => n + i.base, 0)
  const collected = ledger
    .filter((t) => t.kind === "Cobro")
    .reduce((n, t) => n + t.amount, 0)
  const jobs = a.jobs.filter(
    (j) => (!a.jobFilter || j.id === a.jobFilter) && matches(a.search, j.title),
  )
  const cost = ledger
    .filter((t) => t.kind === "Coste")
    .reduce((n, t) => n + t.amount, 0)
  const csv = () =>
    downloadCSV(
      "informe-operativo",
      [
        "Tipo",
        "Referencia",
        "Obra",
        "Fecha",
        "Importe / horas",
        "Cobrado / recibido",
        "Estado",
      ],
      [
        ...invoices.map((i) => [
          i.type,
          i.id,
          a.state.jobs.find((j) => j.id === i.jobId)?.title || "",
          dateES(i.date),
          invoiceTotal(i),
          i.paid,
          invoiceBalance(i) > 0 ? "Pendiente" : "Saldada",
        ]),
        ...reports.map((r) => [
          "Parte",
          r.id,
          a.state.jobs.find((j) => j.id === r.jobId)?.title || "",
          dateES(r.date),
          r.hours,
          r.overtime,
          r.status,
        ]),
        ...purchases.map((p) => [
          "Pedido",
          p.id,
          a.state.jobs.find((j) => j.id === p.jobId)?.title || "",
          dateES(p.date),
          p.qty * p.unitCost,
          p.received * p.unitCost,
          p.received === p.qty ? "Completa" : "Pendiente",
        ]),
        ...ledger.map((t) => [
          t.kind,
          t.reference,
          a.state.jobs.find((j) => j.id === t.jobId)?.title || "",
          dateES(t.date),
          t.amount,
          0,
          "Movimiento",
        ]),
        ...jobs.map((j) => [
          "Coste acumulado",
          j.id,
          j.title,
          "Acumulado",
          j.actualCost,
          j.plannedCost,
          j.status,
        ]),
      ],
    )
  return (
    <>
      <div className="a-toolbar">
        <div className="a-action-row">
          <label>
            Desde
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            Hasta
            <input
              type="date"
              min={from}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        <button className="a-button" onClick={csv}>
          <ArrowDownToLine size={16} />
          Exportar CSV
        </button>
      </div>
      <div className="a-stats">
        <Stat
          title="Ventas (base)"
          value={euro(sales)}
          detail="Facturas del periodo"
        />
        <Stat
          title="Cobros del periodo"
          value={euro(collected)}
          detail="Movimientos registrados en esas fechas"
        />
        <Stat
          title="Horas registradas"
          value={reports.reduce((n, r) => n + r.hours, 0)}
          detail="Partes del periodo"
        />
        <Stat
          title="Costes del periodo"
          value={euro(cost)}
          detail="Costes imputados en esas fechas"
        />
      </div>
      <Panel
        title="Coste y margen por obra"
        subtitle="Previsión y acumulados de obra; abajo se detallan los movimientos del periodo seleccionado."
      >
        <Table
          label="Rentabilidad acumulada por obra"
          headings={[
            "Obra",
            "Presupuesto base",
            "Coste previsto",
            "Coste acumulado",
            "Margen estimado",
            "Saldo de cobro",
          ]}
          rows={jobs.map((j) => [
            j.title,
            euro(j.budget),
            euro(j.plannedCost),
            euro(j.actualCost),
            euro(j.budget - j.plannedCost),
            euro(finances(a.state, j.id).balance),
          ])}
        />
      </Panel>
      <div className="a-two-columns">
        <Panel
          title="Ventas por periodo"
          subtitle="Base de facturas seleccionadas"
        >
          <div className="a-report-bars">
            {jobs.map((j) => {
              const total = issued
                .filter((i) => i.jobId === j.id)
                .reduce((n, i) => n + i.base, 0)
              return (
                <div key={j.id}>
                  <span>
                    {j.title}
                    <strong>{euro(total)}</strong>
                  </span>
                  <div>
                    <i
                      style={{
                        width: `${Math.max(0, (total / Math.max(1, sales)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </Panel>
        <Panel title="Compras y horas">
          <p>
            Margen del periodo (base facturada − costes):{" "}
            <strong>{euro(sales - cost)}</strong>
          </p>
          <p>
            Pagos del periodo:{" "}
            <strong>
              {euro(
                ledger
                  .filter((t) => t.kind === "Pago")
                  .reduce((n, t) => n + t.amount, 0),
              )}
            </strong>
          </p>
          <p>
            Pedidos creados en el periodo:{" "}
            <strong>
              {euro(purchases.reduce((n, p) => n + p.qty * p.unitCost, 0))}
            </strong>
          </p>
          <p>
            Compras recibidas en el periodo:{" "}
            <strong>
              {euro(
                ledger
                  .filter((t) => t.kind === "Compra")
                  .reduce((n, t) => n + t.amount, 0),
              )}
            </strong>
          </p>
          <p>
            Horas aprobadas del periodo:{" "}
            <strong>
              {reports
                .filter((r) => r.status === "Aprobado")
                .reduce((n, r) => n + r.hours, 0)}{" "}
              h
            </strong>
          </p>
          <p>
            Horas extra del periodo:{" "}
            <strong>{reports.reduce((n, r) => n + r.overtime, 0)} h</strong>
          </p>
          <p className="a-note">
            El CSV incluye facturas, partes, pedidos y movimientos del periodo,
            además de los costes acumulados de obra identificados como tales.
          </p>
        </Panel>
      </div>
    </>
  )
}
