"use client"

import { ArrowUpRight } from "lucide-react"
import { JobLinks } from "@/features/admin/obras/links"
import { AssignmentEditor } from "@/features/admin/obras/assignment-editor"
import { useActions } from "@/features/admin/shared/hooks/use-actions"
import { matches, options } from "@/features/admin/shared/state/admin-context"
import { dateES, euro, finances } from "@/features/admin/shared/state/model"
import { Badge } from "@/features/admin/shared/ui/badge"
import { Empty } from "@/features/admin/shared/ui/empty"
import { Panel } from "@/features/admin/shared/ui/panel"
import { useState } from "react"

export function JobsView() {
  const a = useActions()
  const [selected, setSelected] = useState("")
  const [tab, setTab] = useState("Resumen")
  const [showArchived, setShowArchived] = useState(false)
  const jobs = a.jobs.filter(
    (j) =>
      (Boolean(j.archived) === showArchived || a.jobFilter === j.id) &&
      (!a.jobFilter || a.jobFilter === j.id) &&
      matches(
        a.search,
        j.title,
        j.id,
        j.entries.map((e) => e.text),
      ) &&
      (a.statusFilter === "Activas"
        ? j.status !== "Entregada"
        : matches(a.statusFilter, j.status)),
  )
  const job = jobs.find((j) => j.id === selected) || jobs[0]
  const tabs = [
    "Resumen",
    "Diario e incidencias",
    "Tareas y entrega",
    ...(a.admin ? ["Vinculaciones", "Equipo"] : []),
  ]
  const createJob = () => {
    const id = crypto.randomUUID()
    a.edit({
      title: "Nueva obra",
      description: "Podrás asignar el cliente y vincular presupuestos y gastos en la ficha de la obra.",
      submit: "Crear obra",
      fields: [{ name: "title", label: "Nombre de la obra" }],
      onSubmit: async ({ title }) => {
        const saved = await a.dispatch({ type: "job.create", id, title })
        if (saved) {
          a.nav("Obras")
          setShowArchived(false)
          setSelected(id)
          setTab("Vinculaciones")
        }
        return saved
      },
    })
  }
  const addEntry = () =>
    job &&
    a.edit({
      title: "Añadir registro de obra",
      fields: [
        {
          name: "kind",
          label: "Tipo de registro",
          options: options([
            "Diario",
            "Incidencia",
            "Cambio de alcance",
            "Certificación",
            "Entrega",
            "Garantía",
            "Posventa",
            "Hito",
          ]),
        },
        { name: "text", label: "Detalle", type: "textarea" },
      ],
      onSubmit: (v) =>
        a.dispatch({
          type: "job.entry",
          id: job.id,
          kind: v.kind,
          text: v.text,
        }),
    })
  return (
    <>
      {a.admin && (
        <div className="a-toolbar">
          <label className="a-action-row"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Mostrar archivadas</label>
          <button className="a-button" onClick={createJob}>Nueva obra</button>
        </div>
      )}
      <div className="a-record-tabs">
        {jobs.map((j) => (
          <button
            className={job?.id === j.id ? "active" : ""}
            key={j.id}
            onClick={() => setSelected(j.id)}
          >
            <small>Obra</small>
            <strong>{j.title}</strong>
            <span>
              {j.status} · {j.progress}%
            </span>
          </button>
        ))}
      </div>
      {job ? (
        <>
          <Panel
            title={job.title}
            subtitle={a.state.leads.find((l) => l.id === job.leadId)?.name}
            action={<Badge>{job.archived ? "Archivada" : job.status}</Badge>}
          >
            <div className="a-job-header">
              <div>
                <p>
                  {job.start && job.end
                    ? `Del ${dateES(job.start)} al ${dateES(job.end)}`
                    : job.start
                      ? `Inicio: ${dateES(job.start)} · Fin pendiente de definir`
                      : job.end
                        ? `Inicio pendiente de definir · Fin: ${dateES(job.end)}`
                        : "Fechas de inicio y fin pendientes de definir"}
                </p>
                <progress max={100} value={job.progress} />
                <strong>{job.progress}% de avance</strong>
              </div>
              <div className="a-action-row">
                {a.admin && <button className="a-button secondary" onClick={() => a.edit({
                  title: job.archived ? "Restaurar obra" : "Archivar obra",
                  description: job.archived ? "La obra volverá a la lista activa." : "Se conservarán los documentos, las asignaciones y el historial de la obra.",
                  fields: [],
                  submit: job.archived ? "Restaurar" : "Archivar",
                  onSubmit: () => a.dispatch({ type: "job.archive", id: job.id, archived: !job.archived }),
                })}>{job.archived ? "Restaurar obra" : "Archivar obra"}</button>}
                {a.admin && job.archived && <button className="a-button danger" onClick={() => a.edit({
                  title: "Eliminar obra",
                  description: `Se eliminará definitivamente «${job.title}» y sus registros de trabajo. El sistema bloqueará el borrado si existe historial económico.`,
                  fields: [{ name: "confirmation", label: "Escribe ELIMINAR para confirmar" }],
                  destructive: true,
                  submit: "Eliminar obra",
                  onSubmit: async values => {
                    if (values.confirmation.trim() !== "ELIMINAR") throw new Error("Escribe ELIMINAR para confirmar la eliminación de esta obra.")
                    const ok = await a.dispatch({ type: "job.delete", id: job.id })
                    if (ok) { setSelected(""); a.nav("Obras") }
                    return ok
                  },
                })}>Eliminar obra</button>}

                {a.admin && !job.archived && (
                  <button
                    className="a-button"
                    onClick={() => a.invoice(job.id)}
                  >
                    Crear factura
                  </button>
                )}
                {a.manager && !job.archived && (
                  <button
                    className="a-button secondary"
                    onClick={() =>
                      a.edit({
                        title: "Actualizar avance",
                        fields: [
                          {
                            name: "progress",
                            label: "Avance (%)",
                            type: "number",
                            min: 0,
                            max: 100,
                            value: job.progress,
                          },
                          {
                            name: "status",
                            label: "Estado",
                            value: job.status,
                            options: options([
                              "Planificación",
                              "En curso",
                              "Entregada",
                            ]),
                          },
                        ],
                        onSubmit: (v) =>
                          a.dispatch({
                            type: "job.progress",
                            id: job.id,
                            progress: Number(v.progress),
                            status: v.status,
                          }),
                      })
                    }
                  >
                    Actualizar avance
                  </button>
                )}
              </div>
            </div>
            <div className="a-tabs">
              {tabs.map((t) => (
                <button
                  key={t}
                  className={tab === t ? "active" : ""}
                  onClick={() => setTab(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab === "Resumen" && (
              <>
                <div className="a-detail-grid">
                  <div>
                    <h3>Calendario e hitos</h3>
                    {a.state.events
                      .filter(
                        (e) =>
                          e.jobId === job.id,
                      )
                      .map((e) => (
                        <button
                          key={e.id}
                          className="a-related"
                          onClick={() => a.nav("Agenda", "", job.id)}
                        >
                          {dateES(e.start)} · {e.title} <ArrowUpRight aria-hidden="true" size="1em" strokeWidth={1.6} style={{ display: "inline-block", verticalAlign: "-0.12em", flexShrink: 0 }} />
                        </button>
                      ))}
                    {job.entries
                      .filter((e) => e.kind === "Hito")
                      .map((e) => (
                        <p key={e.id}>{e.text}</p>
                      ))}
                    <button
                      className="a-link"
                      onClick={() => a.nav("Agenda", "", job.id)}
                    >
                      Ver planificación →
                    </button>
                  </div>
                  <div>
                    {a.admin && <><h3>Equipo asignado</h3>
                    {job.assignedEmployeeIds.map((id) => (
                      <p key={id}>
                        {a.employees.find((e) => e.id === id)?.name} ·{" "}
                        {a.employees.find((e) => e.id === id)?.title}
                      </p>
                    ))}
                    {!job.assignedEmployeeIds.length && (
                      <p>La obra aún no tiene personal asignado.</p>
                    )}
                    </>}
                    <h3>Seguimiento</h3>
                    <p>
                      {job.tasks.filter((t) => t.done).length} /{" "}
                      {job.tasks.length} tareas completadas
                    </p>
                    <p>
                      {
                        job.entries.filter((e) => e.kind === "Incidencia")
                          .length
                      }{" "}
                      incidencias registradas
                    </p>
                  </div>
                </div>
                {a.manager && (
                  <>
                    <div className="a-financial-strip">
                      <div>
                        Presupuesto base<strong>{euro(job.budget)}</strong>
                      </div>
                      <div>
                        Coste previsto<strong>{euro(job.plannedCost)}</strong>
                      </div>
                      <div>
                        Margen estimado a fin de obra
                        <strong>{euro(job.budget - job.plannedCost)}</strong>
                      </div>
                    </div>
                  </>
                )}
                {a.admin && (
                  <div className="a-financial-strip">
                    <button onClick={() => a.nav("Facturación", "", job.id)}>
                      Facturado con impuestos
                      <strong>{euro(finances(a.state, job.id).sales)}</strong>
                    </button>
                    <button onClick={() => a.nav("Facturación", "", job.id)}>
                      Cobrado
                      <strong>
                        {euro(finances(a.state, job.id).collected)}
                      </strong>
                    </button>
                    <button
                      onClick={() => a.nav("Facturación", "Pendiente", job.id)}
                    >
                      Saldo pendiente
                      <strong>{euro(finances(a.state, job.id).balance)}</strong>
                    </button>
                  </div>
                )}
              </>
            )}
            {tab === "Diario e incidencias" && (
              <>
                <div className="a-toolbar">
                  <p>Diario, cambios, certificaciones y seguimiento</p>
                  {a.manager && !job.archived && (
                    <button className="a-button" onClick={addEntry}>
                      + Añadir registro
                    </button>
                  )}
                </div>
                {job.entries.map((entry) => (
                  <article className="a-timeline-note" key={entry.id}>
                    <Badge>{entry.kind}</Badge>
                    <small>{dateES(entry.date)}</small>
                    <p>{entry.text}</p>
                  </article>
                ))}
                {!job.entries.length && (
                  <Empty>El diario está listo para el primer registro.</Empty>
                )}
              </>
            )}
            {tab === "Tareas y entrega" && (
              <>
                <h3>Lista de comprobación</h3>
                {job.tasks.map((task) => (
                  <label className="a-task" key={task.id}>
                    <input
                      type="checkbox"
                      checked={task.done}
                      disabled={!a.admin || job.archived}
                      onChange={() =>
                        a.dispatch({
                          type: "task.toggle",
                          jobId: job.id,
                          id: task.id,
                        })
                      }
                    />
                    <span>{task.title}</span>
                    <Badge>{task.done ? "Completada" : "Pendiente"}</Badge>
                  </label>
                ))}
                {a.manager && !job.archived && (
                  <button className="a-button secondary" onClick={addEntry}>
                    Añadir entrega, garantía o posventa
                  </button>
                )}
                {job.entries
                  .filter((e) =>
                    [
                      "Entrega",
                      "Garantía",
                      "Posventa",
                      "Certificación",
                      "Cambio de alcance",
                    ].includes(e.kind),
                  )
                  .map((e) => (
                    <p className="a-timeline-note" key={e.id}>
                      <strong>{e.kind}</strong> · {e.text}
                    </p>
                  ))}
                <p className="a-note">
                  Los cambios de alcance y certificaciones se registran como
                  notas; no recalculan el contrato.
                </p>
              </>
            )}
            {tab === "Vinculaciones" && a.admin && <JobLinks key={job.id} job={job} />}
            {tab === "Equipo" && a.admin && (
              job.archived ? <p>Restaura la obra para modificar el equipo.</p> :
              <AssignmentEditor key={`${job.id}-${job.assignedEmployeeIds.join()}`} job={job} />
            )}
          </Panel>
        </>
      ) : (
        <Empty>{showArchived ? "No hay obras archivadas." : "No hay obras visibles con estos filtros."}</Empty>
      )}
    </>
  )
}
