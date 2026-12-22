"use client"

import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { matches } from "@/features/admin/shared/state/admin-context"
import { dateES, euro, MY_EMPLOYEE } from "@/features/admin/shared/state/model"
import { Badge } from "@/features/admin/shared/ui/badge"
import { Panel } from "@/features/admin/shared/ui/panel"
import { Table } from "@/features/admin/shared/ui/table"
import { Clock3 } from "lucide-react"

export function PeopleView() {
  const a = useActions()
  const operator = a.role === "Operario"
  const employees = a.state.employees.filter(
    (e) =>
      (!operator || e.id === MY_EMPLOYEE) &&
      (!a.personFilter || e.id === a.personFilter) &&
      matches(a.search, e.name, e.title) &&
      (!a.jobFilter ||
        a.state.jobs.find((j) => j.id === a.jobFilter)?.assignedEmployeeIds.includes(e.id)),
  )
  const reports = a.state.reports.filter(
    (r) =>
      (!operator || r.employeeId === MY_EMPLOYEE) &&
      (!a.personFilter || r.employeeId === a.personFilter) &&
      (!a.jobFilter || r.jobId === a.jobFilter) &&
      matches(a.statusFilter, r.status),
  )
  const absences = a.state.absences.filter(
    (r) =>
      (!operator || r.employeeId === MY_EMPLOYEE) &&
      (!a.personFilter || r.employeeId === a.personFilter) &&
      matches(a.statusFilter, r.status),
  )
  const shifts = a.state.shifts.filter(
    (r) =>
      (!operator || r.employeeId === MY_EMPLOYEE) &&
      (!a.personFilter || r.employeeId === a.personFilter),
  )
  const openShift = a.state.shifts.find(
    (r) => r.employeeId === MY_EMPLOYEE && !r.end,
  )
  return (
    <>
      {operator && (
        <Panel
          title="Mi jornada"
          subtitle="Control de jornada"
        >
          <div className="a-clock-panel">
            <div>
              <Clock3 size={24} />
              <strong>
                {openShift ? "Jornada en curso" : "Fuera de jornada"}
              </strong>
              {openShift && (
                <span>
                  Entrada:{" "}
                  {new Date(openShift.start).toLocaleTimeString("es-ES", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Europe/Madrid",
                  })}
                </span>
              )}
            </div>
            <button
              className="a-button"
              onClick={() => a.dispatch({ type: "shift.toggle" })}
            >
              {openShift ? "Fichar salida" : "Fichar entrada"}
            </button>
            <button className="a-button secondary" onClick={() => a.report()}>
              Registrar parte
            </button>
            <button className="a-button secondary" onClick={a.absence}>
              Solicitar vacaciones / ausencia
            </button>
          </div>
        </Panel>
      )}
      <div className="a-employee-grid">
        {employees.map((e) => (
          <Panel key={e.id}>
            <div className="a-employee-heading">
              <span className="a-avatar">
                {e.name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")}
              </span>
              <div>
                <h3>{e.name}</h3>
                <p>{e.title}</p>
              </div>
            </div>
            <p>Jornada: 08:00–16:00</p>
            <p>
              Formación preventiva hasta {dateES(e.trainingExpiry)}
            </p>
            
            <div className="a-employee-stats">
              <span>
                <strong>
                  {a.state.reports
                    .filter((r) => r.employeeId === e.id)
                    .reduce((n, r) => n + r.hours, 0)}{" "}
                  h
                </strong>
                Registradas
              </span>
              <span>
                <strong>
                  {a.state.reports
                    .filter((r) => r.employeeId === e.id)
                    .reduce((n, r) => n + r.overtime, 0)}{" "}
                  h
                </strong>
                Extra
              </span>
            </div>
          </Panel>
        ))}
      </div>
      <Panel
        title="Partes de obra"
        subtitle="La aprobación imputa horas ordinarias, extra al 150% y dietas al coste de obra"
      >
        <Table
          label="Partes de horas e incidencias"
          headings={[
            "Persona / Fecha",
            "Obra",
            "Trabajo / Incidencia",
            "Horas / Extra / Dieta",
            "Estado",
            "Acción",
          ]}
          rows={reports.map((r) => [
            <span key={r.id}>
              {a.state.employees.find((e) => e.id === r.employeeId)?.name}
              <small>{dateES(r.date)}</small>
            </span>,
            a.state.jobs.find((j) => j.id === r.jobId)?.title,
            <span key={r.id}>
              {r.text}
              {r.incident && (
                <small className="a-incident">⚑ {r.incident}</small>
              )}
            </span>,
            `${r.hours} h / ${r.overtime} h / ${euro(r.allowance)}`,
            <Badge key={r.id}>{r.status}</Badge>,
            ["Dirección", "Jefe de obra"].includes(a.role) &&
            r.status === "Pendiente" ? (
              <button
                key={r.id}
                className="a-button small"
                onClick={() => a.dispatch({ type: "report.approve", id: r.id })}
              >
                Revisar y aprobar
              </button>
            ) : (
              "—"
            ),
          ])}
        />
      </Panel>
      <Panel
        title="Vacaciones y ausencias"
        subtitle="Las solicitudes aprobadas aparecen automáticamente en Agenda"
      >
        <Table
          label="Solicitudes de vacaciones"
          headings={["Persona", "Tipo", "Desde", "Hasta", "Estado", "Acción"]}
          rows={absences.map((r) => [
            a.state.employees.find((e) => e.id === r.employeeId)?.name,
            r.kind,
            dateES(r.start),
            dateES(r.end),
            <Badge key={r.id}>{r.status}</Badge>,
            a.admin && r.status === "Pendiente" ? (
              <button
                key={r.id}
                className="a-button small"
                onClick={() =>
                  a.dispatch({ type: "absence.approve", id: r.id })
                }
              >
                Aprobar ausencia
              </button>
            ) : (
              "—"
            ),
          ])}
        />
      </Panel>
      <Panel title="Registro de fichajes">
        <Table
          label="Fichajes de entrada y salida"
          headings={["Persona", "Fecha", "Entrada", "Salida", "Duración"]}
          rows={shifts.map((r) => [
            a.state.employees.find((e) => e.id === r.employeeId)?.name,
            dateES(r.start),
            new Date(r.start).toLocaleTimeString("es-ES", {
              timeZone: "Europe/Madrid",
            }),
            r.end
              ? new Date(r.end).toLocaleTimeString("es-ES", {
                  timeZone: "Europe/Madrid",
                })
              : "En curso",
            r.end
              ? `${Math.max(0, (Date.parse(r.end) - Date.parse(r.start)) / 3600000).toFixed(2)} h`
              : "—",
          ])}
        />
        <p className="a-note">
          Fichar registra la jornada; el parte indica el trabajo realizado. Los
          fichajes no se imputan dos veces a los costes.
        </p>
      </Panel>
    </>
  )
}
