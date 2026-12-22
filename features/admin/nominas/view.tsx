"use client"

import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { matches } from "@/features/admin/shared/state/admin-context"
import { euro, MY_EMPLOYEE, payrollNet } from "@/features/admin/shared/state/model"
import { Badge } from "@/features/admin/shared/ui/badge"
import { Panel } from "@/features/admin/shared/ui/panel"
import { Stat } from "@/features/admin/shared/ui/stat"
import { Table } from "@/features/admin/shared/ui/table"
import { Printer } from "lucide-react"
import { useState } from "react"

export function PayrollView() {
  const a = useActions()
  const [month, setMonth] = useState("2026-11")
  const rows = a.state.payrolls.filter(
    (p) =>
      (a.role !== "Operario" || p.employeeId === MY_EMPLOYEE) &&
      (!a.personFilter || p.employeeId === a.personFilter) &&
      (!a.jobFilter ||
        a.state.jobs
          .find((j) => j.id === a.jobFilter)
          ?.assignedEmployeeIds.includes(p.employeeId)) &&
      p.month === month &&
      matches(a.statusFilter, p.status) &&
      matches(
        a.search,
        p.id,
        a.state.employees.find((e) => e.id === p.employeeId)?.name,
      ),
  )
  return (
    <>
      <div className="a-toolbar">
        <label>
          Mes
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        <Badge tone="warning">Simulación · Sin cálculo laboral real</Badge>
      </div>
      <div className="a-stats">
        <Stat
          title="Nóminas"
          value={rows.length}
          detail="En el periodo y perfil visibles"
        />
        <Stat
          title="Devengos"
          value={euro(
            rows.reduce((n, p) => n + p.base + p.extra + p.allowance, 0),
          )}
          detail="Base + complementos + dietas"
        />
        <Stat
          title="Deducciones"
          value={euro(rows.reduce((n, p) => n + p.deduction, 0))}
          detail="Importe agregado ilustrativo"
        />
        <Stat
          title="Líquido"
          value={euro(rows.reduce((n, p) => n + payrollNet(p), 0))}
          detail="Sin transferencias reales"
        />
      </div>
      <Panel
        title={
          a.role === "Operario" ? "Mi nómina" : "Listado de nóminas"
        }
      >
        <Table
          label="Nóminas"
          headings={[
            "Referencia / Empleado",
            "Base",
            "Complementos / Dietas",
            "Deducción",
            "Líquido",
            "Estado",
            "Acciones",
          ]}
          rows={rows.map((p) => [
            <span key={p.id}>
              {p.id}
              <small>
                {a.state.employees.find((e) => e.id === p.employeeId)?.name}
              </small>
            </span>,
            euro(p.base),
            `${euro(p.extra)} / ${euro(p.allowance)}`,
            euro(p.deduction),
            <strong key={p.id}>{euro(payrollNet(p))}</strong>,
            <Badge key={p.id}>{p.status}</Badge>,
            <div className="a-table-actions" key={p.id}>
              {a.admin && p.status === "Borrador" && (
                <button
                  className="a-link"
                  onClick={() =>
                    a.dispatch({ type: "payroll.review", id: p.id })
                  }
                >
                  Revisar
                </button>
              )}
              {a.admin && p.status === "Revisada" && (
                <button
                  className="a-link"
                  onClick={() =>
                    a.confirm(
                      "Simular pago de nómina",
                      `Se marcará ${p.id} como pagada solo en esta. No se enviará ninguna orden de pago. Líquido: ${euro(payrollNet(p))}.`,
                      () => a.dispatch({ type: "payroll.pay", id: p.id }),
                      "Marcar como pagada",
                    )
                  }
                >
                  Simular pago
                </button>
              )}
              <button
                className="a-link"
                onClick={() => a.print({ kind: "payroll", value: p })}
              >
                <Printer size={15} />
                Vista imprimible
              </button>
            </div>,
          ])}
        />
        <p className="a-note">
          Las horas y dietas de los partes no recalculan estas nóminas. Operario solo puede
          ver su propia ficha.
        </p>
      </Panel>
    </>
  )
}
