"use client";
import { toast } from '@/components/ui/toast'
import { LoadingLogo } from "@/features/admin/shared/ui/loading-logo"
import {AdminWorkforceView} from './admin-view';
import {RequestForm,ConfigForm} from './forms';
import { LaborSupportPanel, PermissionSelector } from './support';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Panel } from '../shared/ui/panel';
import { Table } from '../shared/ui/table';
import { PrivatePeople } from '../personal/private-people';
import type { PrivateEmployee } from '../personal/types';
import { clockLabor, configureLabor, requestLabor, resolveLabor, laborRequestHistory,loadLaborTemplates,proposeLaborDates,acceptLaborProposal,supportLabor } from './actions';
import { today, useLabor } from './provider';
import { duration, kinds, statuses, type Day, type Employee, type LaborRequest, type Schedule, type Shift } from './types';
export const adminSections = ['Control de empleados', 'Fichajes', 'Vacaciones y ausencias', 'Autorizaciones', 'Informes'];
export const workerSections = ['Mi fichaje', 'Mi calendario', 'Mis solicitudes'];
const tabs: Record<string, string[]> = {
    'Control de empleados': ['Plantilla', 'Disponibilidad', 'Horarios', 'Configuración'],
    'Fichajes': ['Tiempo real', 'Registro horario', 'Incidencias', 'Horas extraordinarias'],
    'Vacaciones y ausencias': ['Calendario laboral', 'Vacaciones', 'Ausencias', 'Permisos', 'Saldos'],
    'Autorizaciones': ['Pendientes', 'En revisión', 'Aprobadas', 'Rechazadas', 'Historial'],
    'Informes': ['Registro horario', 'Vacaciones y ausencias', 'Estadísticas', 'Auditoría', 'Inspección de Trabajo'],
    'Mi fichaje': ['Hoy', 'Mis registros', 'Correcciones'], 'Mi calendario': ['Calendario laboral'], 'Mis solicitudes': ['Historial']
};
function dateTime(value: string | null, z = 'Europe/Madrid') { return value ? new Date(value).toLocaleString('es-ES', { timeZone: z, dateStyle: 'short', timeStyle: 'short' }) : '—'; }
function state(e: Employee) { return e.open_shift ? (e.open_shift.break_open ? 'En descanso' : 'Trabajando') : e.closed_shift?'Jornada finalizada':'Sin iniciar jornada'; }
function iso(value: string) { return value ? new Date(value).toISOString() : ''; }
function PersonalWorkforceView({ section, onSection, employees, configured, loadError }: {
    section: string;
    onSection: (s: string) => void;
    employees: PrivateEmployee[];
    configured: boolean;
    loadError: boolean;
}) {
    const l = useLabor(), [tab, setTab] = useState(''), [person, setPerson] = useState(''), [search, setSearch] = useState(''), [page, setPage] = useState(0), [detail, setDetail] = useState('');
    const [editShift, setEditShift] = useState('');
    const [replacement, setReplacement] = useState<LaborRequest | null>(null), [requestDate, setRequestDate] = useState(today()), [requestKind, setRequestKind] = useState(''), [configMode, setConfigMode] = useState('');
    useEffect(() => { setTab(''); setPage(0); }, [section]);
    useEffect(() => setPage(0), [person, search, tab, l.from, l.to]);
    const data = l.data, admin = data?.admin ?? false, activeTab = (tabs[section] || tabs['Control de empleados']).includes(tab) ? tab : tabs[section]?.[0] || 'Plantilla';
    const visible = (data?.employees || []).filter(e => (!person || e.id === person) && `${e.name} ${e.department} ${e.team} ${e.workplace}`.toLowerCase().includes(search.toLowerCase()));
    const ids = new Set(visible.map(e => e.id)), days = (data?.days || []).filter(d => ids.has(d.employee_id)), shifts = (data?.shifts || []).filter(s => ids.has(s.employee_id)), name = (id: string) => data?.employees.find(e => e.id === id)?.name || 'Empleado';
    const requests = (data?.requests || []).filter(r => ids.has(r.employee_id)), self = data?.employees.find(e => e.id === data.self_id);
    const laborTabs = tabs[section] || tabs['Control de empleados'];
    const keyRef = useRef<Record<string, string>>({});
    const keyFor = (signature: string) => keyRef.current[signature] || (keyRef.current[signature] = crypto.randomUUID());
    async function submitRequest(doc: Record<string, unknown>) { const sig = JSON.stringify(doc); const ok = await l.run(() => requestLabor(doc, keyFor(sig))); if (ok) {
        delete keyRef.current[sig];
        setRequestKind('');
        setEditShift('');
        setReplacement(null);
        toast.success('Solicitud enviada. Puedes consultar su estado aquí; administración la recibe en Autorizaciones.');
        onSection('Mis solicitudes');
    } return ok; }
    async function config(action: string, doc: Record<string, unknown>) { const sig = JSON.stringify({ action, doc }); const ok = await l.run(() => configureLabor(action, doc, keyFor(sig))); if (ok) {
        delete keyRef.current[sig];
        setConfigMode('');
        toast.success('Configuración guardada.');
    } return ok; }
    function edit(id: string) {
        setReplacement(null);
        setEditShift(id);
        setRequestKind('correction');
        if (!data?.shifts.some(s => s.id === id) && self) {
            l.setFrom(self.live.day);
            l.setTo(self.live.day);
        }
    }
    const isCalendar = activeTab === 'Calendario laboral' || activeTab === 'Disponibilidad';
    const personalClock = section === 'Mi fichaje';
    const personalRecords = personalClock && activeTab === 'Mis registros';
    const sortedDays = personalRecords ? [...days].sort((a, b) => b.day.localeCompare(a.day)) : [];
    const correctionForm = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (editShift) correctionForm.current?.focus();
    }, [editShift]);
    const isRecords = activeTab === 'Registro horario' || activeTab === 'Inspección de Trabajo';
    const showRequests = ['Autorizaciones', 'Mis solicitudes'].includes(section) || ['Vacaciones', 'Ausencias', 'Permisos', 'Historial', 'Correcciones'].includes(activeTab);
    const filteredRequests = requests.filter(r => section === 'Autorizaciones' ? (activeTab === 'Pendientes' ? ['pending', 'documentation'].includes(r.status) : activeTab === 'En revisión' ? r.status === 'review' : activeTab === 'Aprobadas' ? ['approved', 'communicated'].includes(r.status) : activeTab === 'Rechazadas' ? r.status === 'rejected' : true) : activeTab === 'Vacaciones' ? r.kind === 'holiday' : activeTab === 'Ausencias' ? ['sick', 'other'].includes(r.kind) : activeTab === 'Permisos' ? r.kind === 'personal' : activeTab === 'Correcciones' ? r.kind === 'correction' : true);
    const requestActions = (r: LaborRequest) => <div className="a-action-row"><RequestHistory id={r.id}/>{r.proposal&&<div><small>Propuesta: {r.proposal.start} – {r.proposal.end} · {r.proposal.reason}</small>{r.status==="review"&&<button className="a-link" disabled={l.busy} onClick={()=>void l.run(()=>acceptLaborProposal(r.id,keyFor(`proposal-${r.id}`)))}>Aceptar fechas y presentar nueva solicitud</button>}</div>}{['pending', 'review', 'documentation'].includes(r.status) ? <>{admin && <><button className="a-link" disabled={l.busy} onClick={() => review(r, 'approved')}>Aprobar</button><button className="a-link" disabled={l.busy} onClick={() => review(r, 'rejected')}>Rechazar</button><button className="a-link" disabled={l.busy} onClick={() => review(r, 'review')}>Revisar</button><button className="a-link" disabled={l.busy} onClick={() => review(r, 'documentation')}>Pedir documentación</button>{r.absence&&r.kind!=="sick"&&<button className="a-link" disabled={l.busy} onClick={async()=>{const start=window.prompt("Inicio propuesto (AAAA-MM-DD):");if(!start)return;const end=window.prompt("Fin propuesto (AAAA-MM-DD):");if(!end)return;const note=window.prompt("Motivo de la propuesta:");if(note)await l.run(()=>proposeLaborDates(r.id,start,end,note))}}>Proponer otras fechas</button>}</>}<button className="a-link" disabled={l.busy} onClick={() => review(r, 'cancelled')}>Cancelar</button></> : r.absence && ['approved', 'communicated'].includes(r.status) ? <><button className="a-link" disabled={l.busy || r.kind === 'sick'} onClick={() => { setReplacement(r); setRequestKind(r.kind); }}>Solicitar modificación</button><button className="a-link" disabled={l.busy} onClick={() => void submitRequest({ kind: 'cancellation', employee_id: r.employee_id, target_id: r.id, reason: 'Solicitud de cancelación' })}>Solicitar cancelación</button></> : null}</div>;
    async function review(r: LaborRequest, decision: string) { const note = window.prompt(`Motivo de ${statuses[decision]?.toLowerCase() || decision} (obligatorio al aprobar o rechazar):`); if (note === null)
        return; if (await l.run(() => resolveLabor(r.id, decision, note)))
        toast.success('Resolución guardada.'); }
    return <div className={personalClock ? "labor-workspace punch-workspace" : "labor-workspace"}>
 {laborTabs.length > 1 && <div className="labor-tabs secondary" aria-label="Apartados">{laborTabs.map(t => <button key={t} className={t === activeTab ? 'active' : ''} onClick={() => setTab(t)} aria-pressed={t === activeTab}>{t}</button>)}</div>}
 {l.error && <p role="alert" className="a-note">{l.error} <button className="a-link" onClick={() => void l.refresh()}>Reintentar carga</button></p>}

 {!data ? (!l.error && <LoadingLogo label="Cargando gestión laboral…" />) : <>
 {((section === 'Mi fichaje' && activeTab === 'Hoy') || (!admin && section === 'Control de empleados')) && <ClockPanel employee={self} onEdit={edit}/>}
 {(!personalClock || personalRecords) && <div className="punch-filters"><div className="a-action-row">{["Hoy","Semana","Mes","Año"].map(p=><button key={p} className="a-button secondary" onClick={()=>{const end=today(),start=new Date(end+"T12:00:00");if(p==="Semana")start.setDate(start.getDate()-(start.getDay()+6)%7);if(p==="Mes")start.setDate(1);if(p==="Año")start.setMonth(0,1);l.setFrom(start.toLocaleDateString("sv-SE"));l.setTo(end)}}>{p}</button>)}</div>
 <div className="labor-filter a-filters"><label>Desde<input type="date" value={l.from} onChange={e => e.target.value && l.setFrom(e.target.value)}/></label><label>Hasta<input type="date" value={l.to} onChange={e => e.target.value && l.setTo(e.target.value)}/></label>{admin && <><label>Empleado<select value={person} onChange={e => setPerson(e.target.value)}><option value="">Toda la plantilla</option>{data.employees.map(e => <option key={e.id} value={e.id}>{e.name}{e.active ? '' : ' (inactivo)'}</option>)}</select></label><label>Buscar<input placeholder="Nombre, equipo, centro…" value={search} onChange={e => setSearch(e.target.value)}/></label></>}<button className="a-button secondary" disabled={l.busy} onClick={() => void l.refresh()}>{l.busy ? 'Actualizando…' : 'Actualizar'}</button></div></div>}
 {section === 'Mis solicitudes' && <div className="a-action-row"><p>Solicita vacaciones, permisos o comunica una ausencia y consulta su estado.</p>{!requestKind && <button className="a-button" disabled={!self || l.busy} onClick={() => {setReplacement(null);setRequestDate(today());setRequestKind('holiday')}}>Nueva solicitud</button>}</div>}
 {requestKind && !replacement && requestKind !== 'correction' && <label className="staff-type-select">Tipo de solicitud<select value={requestKind} onChange={e=>setRequestKind(e.target.value)}>{['holiday','personal','other','sick'].map(k=><option key={k} value={k}>{kinds[k]}</option>)}</select></label>}
 {(activeTab === 'Correcciones' || section === 'Fichajes') && <button className="a-button secondary" onClick={() => {setReplacement(null);setEditShift('');setRequestKind('correction')}}>Solicitar corrección o jornada olvidada</button>}
 {requestKind && <div ref={correctionForm} tabIndex={-1}><RequestForm key={`${requestKind}-${replacement?.id||""}-${requestDate}-${editShift}`} kind={requestKind} employeeId={admin ? person || visible[0]?.id || '' : data.self_id || ''} admin={admin} replacement={replacement} initialDate={requestDate} initialShiftId={editShift} close={() => {setRequestKind('');setReplacement(null);setEditShift('')}} submit={submitRequest}/></div>}
 {configMode && <ConfigForm mode={configMode} employeeId={person || detail || visible[0]?.id || ''} close={() => setConfigMode('')} submit={config}/>}
 {activeTab === 'Plantilla' && <><div className="a-stats"><Metric title="Activos" value={visible.filter(e => e.active).length}/><Metric title="Trabajando" value={visible.filter(e => e.open_shift && !e.open_shift.break_open).length}/><Metric title="En descanso" value={visible.filter(e => e.open_shift?.break_open).length}/><Metric title="Solicitudes pendientes" value={requests.filter(r => ['pending', 'review', 'documentation'].includes(r.status)).length}/></div><Table label="Control de empleados" headings={['Empleado', 'Equipo / centro', 'Estado de fichaje', 'Disponibilidad hoy', 'Tiempo efectivo', 'Acciones']} rows={visible.slice(page * 20, page * 20 + 20).map(e => [<button className="a-link" onClick={() => setDetail(e.id)}>{e.name}</button>, `${e.department || '—'} / ${e.team || '—'} / ${e.workplace || '—'}`, state(e), e.live.justified >= e.live.planned && e.live.justified > 0 ? 'No disponible' : e.live.justified > 0 ? 'Parcialmente disponible' : e.live.planned > 0 ? 'Disponible' : 'Sin horario previsto', duration(e.live.worked), <button className="a-link" onClick={() => { setPerson(e.id); setConfigMode('employee'); }}>Editar ficha</button>])}/><PrivatePeople employees={employees} canCreate={admin} configured={configured} loadError={loadError}/></>}
 {detail && <Panel title={`Ficha · ${name(detail)}`} action={<button className="a-link" onClick={() => setDetail('')}>Cerrar ficha</button>}><p>{data.employees.find(e => e.id === detail)?.title || 'Puesto sin configurar'}</p><div className="a-action-row">{['Fichajes', 'Vacaciones y ausencias', 'Autorizaciones', 'Informes'].map(s => <button className="a-button secondary" key={s} onClick={() => { setPerson(detail); onSection(s); }}>{s}</button>)}<button className="a-button secondary" onClick={() => { setPerson(detail); setConfigMode('schedule'); }}>Asignar horario</button></div><p>Incorporación: {data.employees.find(e => e.id === detail)?.hired_on || 'Pendiente'} · Fin: {data.employees.find(e => e.id === detail)?.left_on || 'Sin fecha'}</p><Table label="Historial de horarios" headings={['Vigencia', 'Contrato', 'Zona', 'Vacaciones', 'Convenio']} rows={data.schedules.filter(s => s.employee_id === detail).map(s => [s.valid_from, s.contract_kind === 'part' ? 'Parcial' : 'Completo', s.timezone, `${s.vacation_days} días ${s.vacation_basis === 'calendar' ? 'naturales' : 'laborables'}`, s.agreement || 'Pendiente de validar'])}/></Panel>}
 {activeTab === 'Tiempo real' && <Table label="Fichajes en tiempo real" headings={['Empleado', 'Estado', 'Entrada', 'Efectivo hoy', 'Descansos', 'Incidencias']} rows={visible.map(e => [e.name, state(e), dateTime(e.open_shift?.starts_at || null, e.live.timezone), duration(e.live.worked), duration(e.live.breaks), e.live.issues.join(' · ') || '—'])}/>}
 {isCalendar && <Panel title={activeTab} subtitle="El estado del fichaje y la disponibilidad son independientes."><div className="a-table-wrap"><table aria-label="Cuadrante laboral"><thead><tr><th>Empleado</th>{[...new Set(days.map(d => d.day))].map(d => <th key={d}>{d.slice(5)}</th>)}</tr></thead><tbody>{visible.map(e => <tr key={e.id}><th>{e.name}</th>{days.filter(d => d.employee_id === e.id).map(d => { const req = requests.find(r => r.absence && r.absence.starts_on <= d.day && r.absence.ends_on >= d.day && ['approved', 'communicated', 'pending', 'review'].includes(r.status)); const text = req?.status === 'pending' || req?.status === 'review' ? 'Solicitud pendiente' : req ? kinds[req.kind] : d.holiday ? 'Festivo' : d.expected > 0 ? 'Jornada' : 'Descanso'; return <td key={d.day}><button className={`labor-cell ${req ? 'leave' : ''}`} title={`${text}: ${duration(d.expected)} previstas; ${duration(d.worked)} trabajadas`} onClick={() => { toast.info(`${e.name}, ${d.day}: ${text}. ${duration(d.worked)} trabajadas. ${duration(d.justified)} justificadas.`); if (!admin) {
            setPerson(e.id);
            setReplacement(null);setRequestDate(d.day);setRequestKind('holiday');
        } }}>{text}<small>{duration(d.expected)}</small></button></td>; })}</tr>)}</tbody></table></div><p>Las solicitudes pendientes no bloquean la disponibilidad. Selecciona un día para consultar el detalle{!admin ? ' y solicitar vacaciones' : ''}.</p></Panel>}
 {(activeTab === 'Horarios' || activeTab === 'Configuración') && <Panel title="Horarios y calendario"><p>Configura los turnos, la jornada y el convenio con vigencia. Las versiones anteriores se conservan.</p><div className="a-action-row">{['schedule', 'holiday', 'employee', 'balance', 'accrual'].map(k => <button key={k} className="a-button secondary" onClick={() => setConfigMode(k)}>{({ schedule: 'Nuevo horario', holiday: 'Añadir festivo', employee: 'Datos laborales', balance: 'Regularizar vacaciones', accrual: 'Registrar devengo proporcional' })[k]}</button>)}</div><Table label="Horarios versionados" headings={['Empleado', 'Desde', 'Jornada', 'Zona horaria', 'Vacaciones', 'Convenio']} rows={data.schedules.filter(s => ids.has(s.employee_id)).map(s => [name(s.employee_id), s.valid_from, s.contract_kind === 'part' ? 'Tiempo parcial' : 'Tiempo completo', s.timezone, `${s.vacation_days} (${s.vacation_basis})`, s.agreement || 'Pendiente de validar'])}/><Table label="Festivos" headings={['Fecha', 'Festivo', 'Ámbito']} rows={data.holidays.map(h => [h.day, h.name, h.employee_id ? name(h.employee_id) : 'Empresa / centro'])}/></Panel>}
 {personalRecords && <PersonalRecords days={sortedDays.slice(page * 20, page * 20 + 20)} shifts={shifts} requests={requests} openShiftId={self?.open_shift?.id} onEdit={edit}/>}
 {(isRecords || activeTab === 'Incidencias' || activeTab === 'Estadísticas') && <><div className="a-stats"><Metric title="Trabajo efectivo" value={duration(days.reduce((n, d) => n + d.worked, 0))}/><Metric title="Horas justificadas" value={duration(days.reduce((n, d) => n + d.justified, 0))}/><Metric title="Extra reconocidas" value={duration(days.reduce((n, d) => n + d.extra, 0))}/><Metric title="Complementarias" value={duration(days.reduce((n, d) => n + d.complementary, 0))}/></div><ExportLinks person={person}/><Table label="Registro diario" headings={['Empleado', 'Fecha', 'Previstas / justificadas', 'Trabajo efectivo', 'Descansos', 'Diferencia', 'Extra / complementarias', 'Revisión']} rows={days.filter(d => activeTab !== 'Incidencias' || d.issues.length).slice(page * 40, page * 40 + 40).map(d => [name(d.employee_id), d.day, `${duration(d.planned)} / ${duration(d.justified)}`, duration(d.worked), duration(d.breaks), duration(d.difference), `${duration(d.extra)} / ${duration(d.complementary)}`, d.issues.join(' · ') || '—'])}/>{isRecords && <Table label="Tramos originales y correcciones" headings={['Empleado', 'Entrada original', 'Salida original', 'Origen', 'Descansos', 'Correcciones', 'Acciones']} rows={shifts.slice(page * 40, page * 40 + 40).map(s => [name(s.employee_id), dateTime(s.starts_at, s.timezone), s.missing_out ? 'No ha fichado salida · Cierre a las 23:59' : dateTime(s.ends_at, s.timezone), s.source, s.breaks.map(b => <p key={b.id}>{dateTime(b.starts_at, s.timezone)} – {dateTime(b.ends_at, s.timezone)} ({b.paid ? 'computable' : 'no computable'})</p>), s.corrections.map(c => <p key={c.id}>{dateTime(c.corrected_start, s.timezone)} – {dateTime(c.corrected_end, s.timezone)} · {c.reason}</p>), (s.ends_at || self?.open_shift?.id !== s.id) && <><button className="a-link" onClick={() => edit(s.id)}>Editar</button>{requests.some(r => r.shift_id === s.id && ['pending', 'review', 'documentation'].includes(r.status)) && <small className="labor-block">Corrección pendiente</small>}</>])}/>}</>}
 {activeTab === 'Horas extraordinarias' && <Panel title="Clasificación y compensaciones" subtitle="Un exceso de jornada requiere revisión; no se clasifica automáticamente."><button className="a-button secondary" onClick={() => setConfigMode('overtime')}>Registrar clasificación o compensación</button><Table label="Horas reconocidas" headings={['Tramo', 'Categoría', 'Duración', 'Motivo']} rows={data.overtime.map(o => [o.shift_id, o.category, duration(o.minutes), o.reason])}/></Panel>}
 {activeTab === 'Correcciones' && <section className="punch-history" aria-label="Correcciones solicitadas">
    <header><h2>Correcciones solicitadas</h2></header>
    {!filteredRequests.length && <p className="punch-empty">Todavía no has solicitado correcciones.</p>}
    {filteredRequests.slice(page * 20, page * 20 + 20).map(r => <article className="punch-day punch-day-body" key={r.id}>
        <strong>{statuses[r.status]}</strong>
        <p>{dateTime(r.payload.start)} – {dateTime(r.payload.end)}</p>
        <p>{r.reason}</p>
        {r.resolution && <p>{r.resolution}</p>}
        {requestActions(r)}
    </article>)}
 </section>}
 {showRequests && activeTab !== 'Correcciones' && <Panel title={section === 'Autorizaciones' ? 'Bandeja centralizada de autorizaciones' : 'Solicitudes'}><Table label="Solicitudes laborales" headings={['Empleado', 'Tipo / fechas', 'Estado', 'Motivo', 'Resolución', 'Acciones']} rows={filteredRequests.slice(page * 20, page * 20 + 20).map(r => [name(r.employee_id), <>{kinds[r.kind]}<small className="labor-block">{r.absence ? `${r.absence.starts_on} – ${r.absence.ends_on} (${r.absence.units} días de vacaciones)` : r.payload.start ? `${dateTime(r.payload.start)} – ${dateTime(r.payload.end)}` : dateTime(r.created_at)}</small></>, statuses[r.status], r.reason || '—', r.resolution || '—', requestActions(r)])}/></Panel>}
 {activeTab === 'Saldos' && <Panel title="Libro de vacaciones" subtitle="Pendientes sin descuento. Las aprobaciones reservan saldo una sola vez; la cancelación lo devuelve."><BalanceTable ids={ids}/>{admin && <button className="a-button secondary" onClick={() => setConfigMode('balance')}>Añadir movimiento justificado</button>}<Table label="Movimientos de vacaciones" headings={['Empleado', 'Periodo', 'Movimiento', 'Días', 'Motivo']} rows={data.ledger.filter(v => ids.has(v.employee_id)).map(v => [name(v.employee_id), v.period, v.kind, Number(v.amount), v.reason])}/></Panel>}
 {activeTab === 'Vacaciones' && <BalanceTable ids={ids}/>}
 {section === 'Informes' && activeTab === 'Vacaciones y ausencias' && <><ExportLinks person={person} kind="absences"/><BalanceTable ids={ids}/><Table label="Resumen de ausencias" headings={['Empleado', 'Tipo', 'Inicio', 'Fin', 'Estado']} rows={requests.filter(r => r.absence).map(r => [name(r.employee_id), kinds[r.kind], r.absence!.starts_on, r.absence!.ends_on, statuses[r.status]])}/></>}
 {activeTab === 'Auditoría' && <><ExportLinks person={person} kind="audit"/><Table label="Auditoría laboral" headings={['Fecha', 'Empleado', 'Usuario', 'Entidad', 'Operación', 'Cambios']} rows={data.audit.filter(a => ids.has(a.employee_id)).slice(page * 40, page * 40 + 40).map(a => [dateTime(a.occurred_at), name(a.employee_id), a.actor_id, a.entity, a.operation, <details><summary>Ver valores</summary><pre>{JSON.stringify({ antes: a.before_data, despues: a.after_data }, null, 2)}</pre></details>])}/></>}
 {data.conflicts.length > 0 && admin && <Panel title="Conflictos de planificación"><p>Revisa las asignaciones; las ausencias no cancelan automáticamente las obras.</p>{data.conflicts.map(c => <p key={`${c.job_id}-${c.absence_id}`}>{name(c.employee_id)} · {c.title} · Ausencia confirmada</p>)}</Panel>}
 {(activeTab === 'Configuración' || section === 'Mis solicitudes' || section === 'Autorizaciones' || activeTab === 'Inspección de Trabajo') && <LaborSupportPanel configuration={activeTab === 'Configuración'}/>}
 {personalRecords && sortedDays.length > 20 && <nav className="a-action-row labor-pagination" aria-label="Páginas de fichajes"><button className="a-button secondary" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Anterior</button><span>{page + 1} de {Math.ceil(sortedDays.length / 20)}</span><button className="a-button secondary" disabled={(page + 1) * 20 >= sortedDays.length} onClick={() => setPage(p => p + 1)}>Siguiente</button></nav>}
 {(!personalClock || (activeTab === 'Correcciones' && filteredRequests.length > 20)) && <div className="a-action-row labor-pagination"><button className="a-button secondary" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Anterior</button><span>Página {page + 1}</span><button className="a-button secondary" disabled={(activeTab === 'Correcciones' ? filteredRequests.length : Math.max(days.length, visible.length, filteredRequests.length, data.audit.length, shifts.length)) <= (page + 1) * (activeTab === 'Plantilla' || showRequests ? 20 : 40)} onClick={() => setPage(p => p + 1)}>Siguiente</button></div>}
 {data.notifications.length > 0 && <details className="labor-notifications"><summary>Notificaciones ({data.notifications.length})</summary><button className="a-link" disabled={l.busy} onClick={()=>void l.run(()=>supportLabor("notification",{}))}>Marcar como leídas</button>{data.notifications.map(n => <p key={n.id}>{dateTime(n.created_at)} · {n.message}</p>)}</details>}
 </>}
 </div>;
}
function timeLabel(value: string | null, zone: string) {
    return value ? new Date(value).toLocaleTimeString('es-ES', { timeZone: zone, hour: '2-digit', minute: '2-digit' }) : '—';
}

function PersonalRecords({ days, shifts, requests, openShiftId, onEdit }: {
    days: Day[];
    shifts: Shift[];
    requests: LaborRequest[];
    openShiftId?: string;
    onEdit: (id: string) => void;
}) {
    const byDay = new Map<string, Shift[]>();
    for (const shift of [...shifts].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
        const day = new Intl.DateTimeFormat('sv-SE', { timeZone: shift.timezone }).format(new Date(shift.starts_at));
        byDay.set(day, [...(byDay.get(day) ?? []), shift]);
    }
    const pending = new Set(requests.filter(r => ['pending', 'review', 'documentation'].includes(r.status)).map(r => r.shift_id));
    return <section className="punch-history" aria-label="Historial de fichajes">
        <header><h2>Historial de fichajes</h2><details className="punch-download"><summary>Descargar</summary><ExportLinks person=""/></details></header>
        {days.length === 0 && <p className="punch-empty">No hay jornadas en el periodo seleccionado.</p>}
        {days.map(day => {
            const entries = byDay.get(day.day) ?? [];
            const warning = day.issues.includes('No ha fichado salida') || entries.some(s => s.missing_out);
            const hasPending = entries.some(s => pending.has(s.id));
            const date = new Date(day.day + 'T12:00:00Z').toLocaleDateString('es-ES', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
            return <details className="punch-day" key={day.day}>
                <summary>
                    <time dateTime={day.day}>{date}</time>
                    <span className="punch-day-state">{warning ? <span data-tone="warning">Sin salida</span> : entries.some(s => s.id === openShiftId) ? 'En curso' : entries.length ? 'Registrada' : 'Sin fichajes'}{hasPending && <span data-tone="warning">Corrección pendiente</span>}</span>
                    <strong>{duration(day.worked)}<small>trabajadas</small></strong>
                </summary>
                <div className="punch-day-body">
                    <dl className="punch-facts">
                        <div><dt>Previstas</dt><dd>{duration(day.planned)}</dd></div>
                        <div><dt>Justificadas</dt><dd>{duration(day.justified)}</dd></div>
                        <div><dt>Descansos</dt><dd>{duration(day.breaks)}</dd></div>
                        <div><dt>Balance</dt><dd>{duration(day.difference)}</dd></div>
                        {day.extra > 0 && <div><dt>Extra</dt><dd>{duration(day.extra)}</dd></div>}
                        {day.complementary > 0 && <div><dt>Complementarias</dt><dd>{duration(day.complementary)}</dd></div>}
                    </dl>
                    {day.issues.length > 0 && <ul className="punch-issues">{day.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
                    {entries.map(shift => <article className="punch-entry" key={shift.id}>
                        <dl className="punch-facts">
                            <div><dt>Entrada</dt><dd>{timeLabel(shift.starts_at, shift.timezone)}</dd></div>
                            <div><dt>{shift.missing_out ? 'Cierre automático' : 'Salida'}</dt><dd>{timeLabel(shift.ends_at, shift.timezone)}</dd></div>
                        </dl>
                        {shift.breaks.map(b => <p key={b.id}>Descanso · {timeLabel(b.starts_at, shift.timezone)} – {timeLabel(b.ends_at, shift.timezone)} · {b.paid ? 'Computable' : 'No computable'}</p>)}
                        {shift.corrections.map(c => <p key={c.id}>Corrección registrada · {timeLabel(c.corrected_start, shift.timezone)} – {timeLabel(c.corrected_end, shift.timezone)} · {c.reason}</p>)}
                        {shift.id !== openShiftId && <button className="a-button secondary" onClick={() => onEdit(shift.id)}>Editar</button>}
                    </article>)}
                </div>
            </details>;
        })}
    </section>;
}

function Metric({ title, value }: {
    title: string;
    value: string | number;
}) { return <div className="a-stat"><span>{title}</span><strong>{value}</strong></div>; }
export function ClockPanel({ employee, onEdit, onOpenRecords }: {
    employee?: Employee;
    onEdit?: (id: string) => void;
    onOpenRecords?: () => void;
}) {
    const l = useLabor(), [now, setNow] = useState(Date.now()), clockKey = useRef<{
        action: string;
        expected: string | null;
        key: string;
    } | null>(null), origin = useRef({ wall: now, server: l.data ? Date.parse(l.data.server_now) : now });
    useEffect(() => { if (l.data)
        origin.current = { wall: Date.now(), server: Date.parse(l.data.server_now) }; }, [l.data]);
    useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
    const estimated = Math.max(0, now - origin.current.wall) + origin.current.server;
    const live = employee?.live;
    const day = live && new Intl.DateTimeFormat('sv-SE', { timeZone: live.timezone }).format(estimated);
    const newDay = Boolean(live && day !== live.day);
    const cutoff = Date.parse(employee?.open_shift?.cutoff || live?.cutoff || '');
    const atCutoff = estimated >= cutoff;
    const refresh = l.refresh;
    useEffect(() => {
        if (newDay || (atCutoff && employee?.open_shift)) void refresh();
    }, [newDay, atCutoff, employee?.open_shift?.id, refresh]);
    if (!employee || !live)
        return <Panel title="Mi fichaje">{!l.data && !l.error ? <LoadingLogo label="Cargando fichaje…" /> : <p>{l.error || 'Administración debe vincular una ficha de empleado activa a tu cuenta.'}</p>}</Panel>;
    const e = employee, open = e.open_shift;
    const delta = Math.max(0, (Math.min(estimated, Number.isNaN(cutoff) ? estimated : cutoff) - Date.parse(l.data?.server_now || '')) / 60000);
    const effective = newDay ? 0 : live.worked + (open && (!open.break_open || open.schedule_snapshot?.paid_break) ? delta : 0);
    const status = newDay ? 'Actualizando jornada' : e.closed_shift?.missing_out || (atCutoff && open) ? 'No ha fichado salida' : state(e);
    const pending = l.data?.requests.some(r => r.shift_id === e.closed_shift?.id && ['pending', 'review', 'documentation'].includes(r.status));
    async function clock(action: string) { const expected = e.last_event; if (!clockKey.current || clockKey.current.action !== action || clockKey.current.expected !== expected)
        clockKey.current = { action, expected, key: crypto.randomUUID() }; const saved = clockKey.current; const ok = await l.run(() => clockLabor(action, saved.key, saved.expected)); if (ok)
        clockKey.current = null; }
    const timer = [Math.floor(effective / 60), Math.floor(effective % 60), Math.floor(effective * 60) % 60]
        .map(n => String(n).padStart(2, '0')).join(':');
    const date = new Date(estimated).toLocaleDateString('es-ES', { timeZone: live.timezone, dateStyle: 'full' });
    return <section className="punch-card" aria-label="Mi fichaje">
        <header>
            <div><p>{date}</p><h2>Mi fichaje</h2></div>
            <span className="punch-status" role="status" data-tone={status === 'No ha fichado salida' || open?.break_open ? 'warning' : open ? 'active' : 'idle'}>{status}</span>
        </header>
        <div className="punch-card-main">
            <div><span className="punch-caption">Tiempo trabajado hoy</span><strong role="timer" aria-label="Tiempo efectivo trabajado">{timer}</strong></div>
            <div className="punch-actions">
                {newDay ? null : e.closed_shift ? <>
                    {onEdit && <button className="a-button secondary" onClick={() => onEdit(e.closed_shift!.id)}>Editar</button>}
                    {pending && <small>Corrección pendiente</small>}
                </> : atCutoff ? <small>El próximo fichaje estará disponible a las 00:00.</small> : !open ?
                    <button className="a-button" disabled={l.busy || !e.active} onClick={() => void clock('in')}>Fichar entrada</button> : <>
                    <button className="a-button" disabled={l.busy} onClick={() => void clock('out')}>Fichar salida</button>
                    <button className="a-button secondary" disabled={l.busy} onClick={() => void clock(open.break_open ? 'return' : 'break')}>{open.break_open ? 'Finalizar descanso' : 'Iniciar descanso'}</button>
                </>}
            </div>
        </div>
        {onOpenRecords ? <footer><button className="a-link" onClick={onOpenRecords}>Ver mi fichaje <span aria-hidden="true">→</span></button></footer> : <dl className="punch-facts">
            <div><dt>Entrada</dt><dd>{timeLabel(open?.starts_at ?? null, live.timezone)}</dd></div>
            <div><dt>Tiempo previsto</dt><dd>{duration(live.expected)}</dd></div>
            <div><dt>Descansos</dt><dd>{duration(live.breaks)}</dd></div>
            <div><dt>Pendiente hoy</dt><dd>{duration(Math.max(0, live.expected - effective))}</dd></div>
        </dl>}
        {onOpenRecords && l.error && <p className="punch-error" role="alert">{l.error}</p>}
    </section>;
}
function BalanceTable({ ids }: {
    ids: Set<string>;
}) { const { data } = useLabor(); if (!data)
    return null; return <Table label="Saldos de vacaciones" headings={['Empleado', 'Periodo', 'Asignado / ajustes', 'Disfrutado', 'Aprobado futuro', 'Pendiente', 'Disponible']} rows={data.employees.filter(e => ids.has(e.id)).flatMap(e => [...new Set(data.ledger.filter(v => v.employee_id === e.id).map(v => v.period).concat(Number(today().slice(0, 4))))].map(year => { const entries = data.ledger.filter(v => v.employee_id === e.id && v.period === year), leaves = data.requests.filter(r => r.employee_id === e.id && r.kind === 'holiday' && Number(r.absence?.starts_on.slice(0, 4)) === year); return [e.name, year, entries.filter(v => v.amount > 0&&v.kind!=='refund').reduce((s, v) => s + Number(v.amount), 0), leaves.filter(r => r.status === 'approved' && r.absence!.ends_on < today()).reduce((n, r) => n + Number(r.absence!.units), 0), leaves.filter(r => r.status === 'approved' && r.absence!.ends_on >= today()).reduce((n, r) => n + Number(r.absence!.units), 0), leaves.filter(r => ['pending', 'review', 'documentation'].includes(r.status)).reduce((n, r) => n + Number(r.absence!.units), 0), entries.reduce((s, v) => s + Number(v.amount), 0)]; }))}/>; }
function ExportLinks({ person, kind = 'records' }: {
    person: string;
    kind?: string;
}) { const l = useLabor(); const query = new URLSearchParams({ from: l.from, to: l.to, employee: person, kind }); return <div className="a-action-row"><a className="a-button secondary" href={`/api/laboral/export?${query}&format=csv`}>Descargar CSV</a><a className="a-button secondary" href={`/api/laboral/export?${query}&format=pdf`}>Descargar PDF</a><a className="a-button secondary" href={`/api/laboral/export?${query}&format=xlsx`}>Descargar Excel</a></div>; }
function RequestHistory({ id }: {
    id: string;
}) { const [history, setHistory] = useState<Awaited<ReturnType<typeof laborRequestHistory>>>([]), [error, setError] = useState(''); return <details onToggle={e => { if (e.currentTarget.open)
    void laborRequestHistory(id).then(setHistory).catch(e => setError(e.message)); }}><summary>Historial</summary>{error && <p role="alert">{error}</p>}{history.map((h, i) => <p key={i}>{dateTime(h.at)} · {statuses[h.status]} · {h.resolution || 'Solicitud registrada'}</p>)}</details>; }


export function WorkforceView(props:Parameters<typeof PersonalWorkforceView>[0]){const {data,error,refresh}=useLabor();if(!data)return error ? <p role="alert" className="labor-error">{error} <button className="a-link" onClick={()=>void refresh()}>Reintentar carga</button></p> : <LoadingLogo label="Preparando tu equipo…" />;return data.admin?<AdminWorkforceView {...props}/>:<PersonalWorkforceView {...props}/>;}
