"use client"

import { ArrowUpRight, BriefcaseBusiness, CalendarDays } from "lucide-react"
import { useLabor } from "@/features/admin/laboral/provider"
import { ClockPanel } from "@/features/admin/laboral/view"
import { useAdmin } from "@/features/admin/shared/state/admin-context"
import { useDemo } from "@/features/admin/shared/state/provider"
import { Panel } from "@/features/admin/shared/ui/panel"
import { WorkspaceDashboard } from "./workspace-dashboard"

function WorkerDashboard() {
  const { state, nav } = useAdmin()
  const { data } = useLabor()
  const { refreshing, error, refreshCRM } = useDemo()
  const employee = data?.employees.find(e => e.id === data.self_id)
  const timeZone = employee?.live.timezone ?? "Europe/Madrid"
  const now = Date.now()
  const jobs = state.jobs.filter(job => !job.archived && job.status !== "Entregada")
  const events = state.events
    .filter(event => Date.parse(event.end) > now)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .slice(0, 3)
  const date = new Intl.DateTimeFormat("es-ES", {
    timeZone, weekday: "short", day: "numeric", month: "short",
    hour: "2-digit", minute: "2-digit",
  })
  const empty = (message: string) => <p>{refreshing ? "Cargando…" : error ? "Datos no disponibles." : message}</p>

  return <div className="worker-home">
    <ClockPanel employee={employee} onOpenRecords={() => nav("Personal", "Mi fichaje")}/>
    {error && <p className="a-note" role="alert">No se pudo actualizar el resumen. <button className="a-link" disabled={refreshing} onClick={() => void refreshCRM(["jobs", "events"]).catch(() => {})}>Reintentar</button></p>}
    <div className="worker-home-panels">
      <Panel title="Mis obras" action={<button className="a-link" onClick={() => nav("Obras")}>Ver obras</button>}>
        {jobs.length === 0 && empty("No tienes obras activas asignadas.")}
        {jobs.slice(0, 3).map(job => <button className="worker-home-row" key={job.id} onClick={() => nav("Obras", "", job.id)}>
          <BriefcaseBusiness size={18} aria-hidden="true"/>
          <span><strong>{job.title}</strong><small>{job.status}</small></span>
          <ArrowUpRight size={16} aria-hidden="true"/>
        </button>)}
      </Panel>
      <Panel title="Próximos eventos" action={<button className="a-link" onClick={() => nav("Agenda")}>Ver agenda</button>}>
        {events.length === 0 && empty("No tienes próximos eventos de trabajo.")}
        {events.map(event => <div className="worker-home-row" key={event.id}>
          <CalendarDays size={18} aria-hidden="true"/>
          <span><strong>{event.title}</strong><small><time dateTime={event.start}>{date.format(new Date(event.start))}</time>{event.location && ` · ${event.location}`}</small></span>
        </div>)}
      </Panel>
    </div>
  </div>
}

export function DashboardView() {
  const { role } = useAdmin()
  return role === "Dirección" ? <WorkspaceDashboard/> : <WorkerDashboard/>
}
