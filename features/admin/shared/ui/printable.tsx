"use client"

import type { Doc } from "@/features/admin/documentacion/types"
import type { Invoice } from "@/features/admin/facturacion/types"
import type { Payroll } from "@/features/admin/nominas/types"
import type { Quote } from "@/features/admin/presupuestos/types"
import {
  dateES,
  euro,
  invoiceBalance,
  invoiceTotal,
  payrollNet,
  quoteTotals,
  type DemoState,
} from "@/features/admin/shared/state/model"
import { documentNumber } from "@/features/admin/shared/utils/document-number"
import { Table } from "@/features/admin/shared/ui/table"
import { Printer } from "lucide-react"
import { useEffect, useRef } from "react"

export type PrintItem =
  | { kind: "quote"; value: Quote }
  | { kind: "invoice"; value: Invoice }
  | { kind: "payroll"; value: Payroll }
  | { kind: "document"; value: Doc }

export function Printable({
  item,
  state,
  close,
}: {
  item: PrintItem | null
  state: DemoState
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (item) ref.current?.showModal()
    else ref.current?.close()
  }, [item])
  if (!item) return null
  const invoiceClient=item.kind==="invoice"?state.leads.find(l=>l.id===(item.value as Invoice).leadId):undefined
  const job =
    "jobId" in item.value
      ? state.jobs.find((j) => j.id === (item.value as Invoice | Doc).jobId)
      : undefined
  return (
    <dialog ref={ref} className="a-print-dialog" onCancel={close}>
      <div className="a-print-controls">
        <strong>Vista imprimible</strong>
        <button className="a-button" onClick={() => window.print()}>
          <Printer size={16} />
          Imprimir
        </button>
        <button className="a-button secondary" onClick={close}>
          Cerrar
        </button>
      </div>
      <article className="a-print-page">
        
        <header>
          <h2>Construccions Germans Moya</h2>
          
          {item.kind === "invoice" ? item.value.status === "draft" && <p>Borrador</p> : item.kind !== "quote" && <p>Sin validez laboral o preventiva</p>}
        </header>
        <h1>
          {item.kind === "quote"
            ? "Presupuesto"
            : item.kind === "invoice"
              ? "Factura"
              : item.kind === "payroll"
                ? "Nómina"
                : "Documento"}{" "}
          · {item.kind === "quote" || item.kind === "invoice" ? documentNumber(item.value.code) : item.value.id}
        </h1>
        {job && <p>Obra: {job.title}</p>}
        {item.kind === "quote" && (
          <>
            <p>
              {item.value.title} · Versión {item.value.version} ·{" "}
              {item.value.status}
            </p>
            <p>
              Cliente:{" "}
              {state.leads.find((l) => l.id === (item.value as Quote).leadId)?.name}
            </p>
            <Table
              label="Partidas de presupuesto"
              headings={["Capítulo / Partida", "Cantidad", "Precio", "Descuento (%)", "Total"]}
              rows={item.value.lines.map((l) => [
                <span key={l.id}>
                  {l.chapter}
                  <br />
                  {l.title}
                </span>,
                `${l.qty} ${l.unit}`,
                euro(l.price),
                `${l.discount ?? 0}%`,
                euro(l.qty * l.price * (1 - (l.discount ?? 0) / 100)),
              ])}
            />
            <p>
              Descuento general adicional: {item.value.discount}% · Impuesto:{" "}
              {item.value.tax}%
            </p>
            <p>
              Base: {euro(quoteTotals(item.value).base)} · Impuesto:{" "}
              {euro(quoteTotals(item.value).tax)}
            </p>
            <h2>Total: {euro(quoteTotals(item.value).total)}</h2>
          </>
        )}
        {item.kind === "invoice" && (
          <>
            <p>{item.value.type === "Recibida" ? "Proveedor" : "Cliente"}: {invoiceClient?.name || item.value.supplierName || "—"}</p>
            <p>
              {item.value.description} · {item.value.type}
            </p>
            <p>
              Fecha: {dateES(item.value.date)} · Vencimiento:{" "}
              {dateES(item.value.due)}
            </p>
            {item.value.status === "draft" && <h2>Factura en borrador</h2>}
            {item.value.draft && <Table label="Partidas de factura" headings={["Descripción", "Cantidad", "Unidad", "Precio", "Descuento (%)", "IVA (%)", "Base"]} rows={item.value.draft.lines.map(l => [l.title, l.qty, l.unit, euro(l.price), `${l.discount}%`, `${l.tax}%`, euro(l.qty * l.price * (1 - l.discount / 100))])} />}
            <p>
              Base: {euro(item.value.base)} · IVA:{" "}
              {euro(invoiceTotal(item.value) - item.value.base)}
            </p>
            <h2>Total: {euro(invoiceTotal(item.value))}</h2>
            <p>Cobrado / pagado: {euro(item.value.paid)}</p>
            <p>{item.value.status === "draft" ? "Pendiente de emisión" : `Pendiente: ${euro(invoiceBalance(item.value))}`}</p>

          </>
        )}
        {item.kind === "payroll" && (
          <>
            <p>
              Empleado:{" "}
              {
                state.employees.find((e) => e.id === item.value.employeeId)
                  ?.name
              }
            </p>
            <p>
              Periodo: {item.value.month.split("-").reverse().join("/")} ·
              Estado: {item.value.status}
            </p>
            <Table
              label="Conceptos de nómina"
              headings={["Concepto", "Devengo", "Deducción"]}
              rows={[
                ["Salario base", euro(item.value.base), "—"],
                ["Complementos", euro(item.value.extra), "—"],
                ["Dietas", euro(item.value.allowance), "—"],
                [
                  "Deducción agregada ilustrativa",
                  "—",
                  euro(item.value.deduction),
                ],
              ]}
            />
            <h2>Líquido: {euro(payrollNet(item.value))}</h2>
            <p>
              No aplica reglas laborales ni calcula
              retenciones reales. No acredita un pago.
            </p>
          </>
        )}
        {item.kind === "document" && (
          <>
            <h2>{item.value.name}</h2>
            <p>
              {item.value.category} · Versión {item.value.version} · Caducidad
              prevista: {dateES(item.value.expires)}
            </p>
            {item.value.data ? (
              <a
                className="a-button"
                download={`documento-${item.value.id}.${item.value.data.startsWith("data:application/pdf") ? "pdf" : "png"}`}
                href={item.value.data}
              >
                Descargar adjunto local
              </a>
            ) : (
              <p>No hay ningún archivo adjunto.</p>
            )}
          </>
        )}
        <footer>
          {" "}
          {dateES(new Date().toISOString())}
        </footer>
      </article>
    </dialog>
  )
}
