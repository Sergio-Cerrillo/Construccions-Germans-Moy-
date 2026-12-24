"use client";
import {useEffect,useState,type FormEvent} from 'react';
import {Panel} from '../shared/ui/panel';
import {PermissionSelector} from './support';
import {useLabor,today} from './provider';
import {loadLaborTemplates} from './actions';
import {kinds,type LaborRequest} from './types';
function dateTime(value:string|null,z='Europe/Madrid'){return value?new Date(value).toLocaleString('es-ES',{timeZone:z,dateStyle:'short',timeStyle:'short'}):'—'}
function iso(value:string){return value?new Date(value).toISOString():''}
function Form({ title, close, submit, children }: {
    title: string;
    close: () => void;
    submit: (f: FormData) => Promise<boolean>;
    children: React.ReactNode;
}) { const { busy } = useLabor(); return <Panel title={title} action={<button className="a-link" onClick={close}>Cerrar</button>}><form className="labor-form" onSubmit={async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); await submit(new FormData(e.currentTarget)); }}>{children}<div className="a-action-row"><button className="a-button" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button><button type="button" className="a-button secondary" disabled={busy} onClick={close}>Cancelar</button></div></form></Panel>; }
export function RequestForm({ kind, employeeId, admin, replacement, initialDate, initialShiftId, close, submit }: {
    kind: string;
    employeeId: string;
    admin: boolean;
    replacement: LaborRequest | null; initialDate: string; initialShiftId?:string;
    close: () => void;
    submit: (doc: Record<string, unknown>) => Promise<boolean>;
}) {
    const { data } = useLabor(), [employee, setEmployee] = useState(replacement?.employee_id || employeeId), [start, setStart] = useState(replacement?.absence?.starts_on || initialDate), [end, setEnd] = useState(replacement?.absence?.ends_on || initialDate), [partial, setPartial] = useState(Boolean(replacement?.absence?.starts_at)), [shift, setShift] = useState(initialShiftId||'');
    const correction = kind === 'correction', schedule = data?.schedules.find(s => s.employee_id === employee && s.valid_from <= start);
    const selectedShift = data?.shifts.find(s => s.id === shift);
    const latestCorrection = selectedShift?.corrections.filter(c => !c.break_id && c.corrected_start && c.corrected_end).at(-1);
    const estimate = () => { if (!schedule)
        return 'Configura primero el calendario'; let n = 0; const a = new Date(start + 'T12:00:00'), b = new Date(end + 'T12:00:00'); for (let count = 0; a <= b && count < 367; count++, a.setDate(a.getDate() + 1)) {
        const day = a.toLocaleDateString('sv-SE'), isoDay = (a.getDay() + 6) % 7 + 1;
        if (schedule.vacation_basis === 'calendar' || (schedule.week[String(isoDay)]?.length && !data?.holidays.some(h => h.day === day && (!h.employee_id || h.employee_id === employee))))
            n++;
    } return `${n} días solicitados. El servidor valida el cómputo definitivo.`; };
    return <Form title={kinds[kind]} close={close} submit={async (f) => {
            const v = Object.fromEntries(f);
            const dates = correction ? { shift_id: shift, break_id: v.break_id || '', start: iso(String(v.start)), end: iso(String(v.end)) } : { start, end, ...(partial ? { partial_start: iso(String(v.partial_start)), partial_end: iso(String(v.partial_end)) } : {}) };
            return submit({ kind, employee_id: employee, reason: v.reason || '', ...(replacement ? { replace_id: replacement.id } : {}), ...(kind === 'personal' ? { permission_id: v.permission_id } : {}), ...dates });
        }}>
 {admin && <label>Empleado<select required value={employee} onChange={e => setEmployee(e.target.value)}><option value="">Seleccionar</option>{data?.employees.filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>}
 {kind === 'personal' && <PermissionSelector />}
 {correction ? <><label>Registro original<select value={shift} onChange={e => setShift(e.target.value)}><option value="">Jornada olvidada (sin registro)</option>{data?.shifts.filter(s => s.employee_id === employee).map(s => <option value={s.id} key={s.id}>{dateTime(s.starts_at)} – {s.missing_out ? 'No ha fichado salida' : dateTime(s.ends_at)}</option>)}</select></label><label>Descanso a corregir<select name="break_id"><option value="">Corregir jornada completa</option>{data?.shifts.find(s => s.id === shift)?.breaks.map(b => <option key={b.id} value={b.id}>{dateTime(b.starts_at)}</option>)}</select></label><label>Entrada declarada<input required type="datetime-local" name="start" key={`start-${selectedShift?.id}`} defaultValue={localInput(latestCorrection?.corrected_start || selectedShift?.starts_at)}/></label><label>Salida declarada<input required type="datetime-local" name="end" key={`end-${selectedShift?.id}`} defaultValue={localInput(latestCorrection?.corrected_end || (selectedShift?.missing_out ? null : selectedShift?.ends_at))}/></label><p>Las horas se interpretan en la zona horaria del dispositivo. Los cambios quedan pendientes hasta que administración los apruebe.</p></> : <><label>Fecha de inicio<input required type="date" value={start} onChange={e => { setStart(e.target.value); if (e.target.value > end)
        setEnd(e.target.value); }}/></label><label>Fecha de fin<input required type="date" min={start} value={end} onChange={e => setEnd(e.target.value)}/></label>{kind === 'holiday' ? <p>{estimate()} No se descuenta saldo hasta la aprobación.</p> : <label className="labor-check"><input type="checkbox" checked={partial} onChange={e => setPartial(e.target.checked)}/>Ausencia parcial</label>}{partial && <><label>Desde (hora local del dispositivo)<input required type="datetime-local" name="partial_start" defaultValue={localInput(replacement?.absence?.starts_at)}/></label><label>Hasta<input required type="datetime-local" name="partial_end" defaultValue={localInput(replacement?.absence?.ends_at)}/></label></>}</>}
 <label>{kind === 'sick' ? 'Observación administrativa opcional (sin diagnósticos)' : 'Motivo u observaciones'}<textarea name="reason" required={correction} minLength={correction ? 3 : 0} maxLength={2000}/></label>{kind === 'sick' && <p>Esta comunicación se registra directamente; no requiere aprobación discrecional. No adjuntes diagnósticos ni partes médicos que la empresa recibe por el INSS.</p>}
 </Form>;
}
export function ConfigForm({ mode, employeeId, close, submit }: {
    mode: string;
    employeeId: string;
    close: () => void;
    submit: (action: string, doc: Record<string, unknown>) => Promise<boolean>;
}) {
    const { data } = useLabor(), [employee, setEmployee] = useState(employeeId), [basis, setBasis] = useState(data?.schedules.find(s=>s.employee_id===employeeId&&s.valid_from<=today())?.vacation_basis||'calendar'), [week, setWeek] = useState<Record<string, number[][]>>(()=>data?.schedules.find(s=>s.employee_id===employeeId&&s.valid_from<=today())?.week||{}), [formError, setFormError] = useState('');
    const [templates,setTemplates]=useState<Awaited<ReturnType<typeof loadLaborTemplates>>>([]);useEffect(()=>{void loadLaborTemplates().then(setTemplates).catch(()=>{})},[]);
 const e = data?.employees.find(e => e.id === employee);
 const assigned=data?.schedules.find(s=>s.employee_id===employee&&s.valid_from<=today());
 const [templateName,setTemplateName]=useState('');
    return <Form title={({ schedule: 'Horario y contrato versionado', holiday: 'Festivo', employee: 'Ficha laboral', balance: 'Movimiento de vacaciones', overtime: 'Horas reconocidas / compensación', accrual: 'Devengo proporcional hasta hoy' })[mode] || mode} close={close} submit={async (f) => { const raw = Object.fromEntries(f), doc: Record<string, unknown> = { ...raw, employee_id: employee }; if (mode === 'schedule') {
        doc.week = week;
        doc.paid_break = raw.paid_break === 'on';
        doc.vacation_basis = basis;
    } if (mode === 'employee')
        doc.active = raw.active === 'on'; try {
        setFormError('');
        return await submit(mode, doc);
    }
    catch (e) {
        setFormError(String(e));
        return false;
    } }}>
 {formError && <p role="alert">{formError}</p>}
 {mode !== 'overtime' && <label>Empleado{mode === 'holiday' ? ' (opcional; vacío para empresa)' : ''}<select required={mode !== 'holiday'} value={employee} onChange={ev => { setEmployee(ev.target.value);const current=data?.schedules.find(s=>s.employee_id===ev.target.value&&s.valid_from<=today());setWeek(current?.week||{});setBasis(current?.vacation_basis||'calendar'); }}><option value="">{mode === 'holiday' ? 'Toda la empresa' : 'Seleccionar'}</option>{data?.employees.filter(e=>!e.deleted_at).map(e => <option value={e.id} key={e.id}>{e.name}</option>)}</select></label>}
 {mode === 'schedule' && <><label>Vigente desde<input name="valid_from" required type="date" defaultValue={today()}/></label><label>Zona horaria<select key={`timezone-${employee}`} name="timezone" defaultValue={assigned?.timezone||'Europe/Madrid'}><option>Europe/Madrid</option><option>Atlantic/Canary</option></select></label><label>Contrato<select key={`contract-${employee}`} name="contract_kind" defaultValue={assigned?.contract_kind||'full'}><option value="full">Completo</option><option value="part">Parcial</option></select></label><label>Jornada anual (pendiente si vacío)<input type="number" min="1" step="0.01" name="annual_hours" key={`annual-${employee}`} defaultValue={assigned?.annual_hours||''}/></label><label>Convenio aplicable (validar con asesoría)<input name="agreement" maxLength={500} key={`agreement-${employee}`} defaultValue={assigned?.agreement||''}/></label><label>Partir de una plantilla<select defaultValue="" onChange={e=>{const t=templates.find(t=>t.id===e.target.value);if(t)setWeek(t.week)}}><option value="">Horario personalizado</option>{templates.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select></label><fieldset><legend>Turnos semanales</legend><p>Indica entrada y salida de cada turno. Si la salida es anterior a la entrada, el turno termina al día siguiente. Puedes añadir varios tramos al día.</p>{['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((day, i) => <div key={day} className="labor-week"><strong>{day}</strong>{(week[String(i + 1)] || []).map((slot, j) => <span key={j}><input aria-label={`${day} entrada ${j + 1}`} type="time" required value={timeValue(slot[0])} onChange={e => setWeek(w => ({ ...w, [i + 1]: w[i + 1].map((s, n) => n === j ? [timeMinutes(e.target.value), (s[1]%1440)<=timeMinutes(e.target.value)?s[1]%1440+1440:s[1]%1440] : s) }))}/><input aria-label={`${day} salida ${j + 1}`} type="time" required value={timeValue(slot[1])} onChange={e => setWeek(w => ({ ...w, [i + 1]: w[i + 1].map((s, n) => n === j ? [s[0], timeMinutes(e.target.value)+(timeMinutes(e.target.value)<=s[0]?1440:0)] : s) }))}/><button type="button" className="a-link" onClick={() => setWeek(w => ({ ...w, [i + 1]: w[i + 1].filter((_, n) => n !== j) }))}>Quitar</button></span>)}<button type="button" className="a-link" onClick={() => setWeek(w => ({ ...w, [i + 1]: [...(w[i + 1] || []), [480, 960]] }))}>Añadir tramo</button></div>)}</fieldset><details className="staff-advanced"><summary>Guardar estos turnos como plantilla</summary><label>Nombre de la plantilla<input value={templateName} onChange={e=>setTemplateName(e.target.value)} placeholder="Por ejemplo, jornada de mañana"/></label><button type="button" className="a-button secondary" disabled={templateName.trim().length<3} onClick={()=>void submit('template',{name:templateName,week,reason:'Nueva plantilla de turnos'})}>Guardar plantilla</button></details><label>Vacaciones anuales<input name="vacation_days" key={`vacation-${employee}`} defaultValue={assigned?.vacation_days||''} type="number" required min={basis === 'calendar' ? 30 : 1} step="0.001"/></label><label>Unidad<select value={basis} onChange={e => setBasis(e.target.value)}><option value="calendar">Días naturales</option><option value="working">Días laborables (validar equivalencia legal)</option></select></label><label className="labor-check"><input type="checkbox" key={`paid-${employee}`} defaultChecked={assigned?.paid_break} name="paid_break"/>Descansos computables según convenio</label></>}
 {mode === 'holiday' && <><label>Fecha<input type="date" name="day" required/></label><label>Nombre<input name="name" required minLength={2}/></label><label>Centro (opcional)<input name="workplace"/></label></>}
 {['balance', 'accrual'].includes(mode) && <><label>Año<input name="period" type="number" required min={2000} max={2200} defaultValue={new Date().getFullYear()}/></label>{mode === 'balance' && <label>Días (+ asignación / − regularización)<input name="amount" type="number" step="0.001" required/></label>}<p>Valida el devengo proporcional, las mejoras del convenio y los periodos anteriores antes de registrar el movimiento. Los saldos no caducan automáticamente.</p></>}
 {mode === 'employee' && <div key={employee}><label>Nombre<input name="name" defaultValue={e?.name} required maxLength={120}/></label><label>Puesto<input name="title" defaultValue={e?.title || ''}/></label><label>Departamento<input name="department" defaultValue={e?.department || ''}/></label><label>Equipo<input name="team" defaultValue={e?.team || ''}/></label><label>Centro<input name="workplace" defaultValue={e?.workplace || ''}/></label><label>Incorporación<input name="hired_on" type="date" defaultValue={e?.hired_on || ''}/></label><label>Fin de contrato<input name="left_on" type="date" defaultValue={e?.left_on || ''}/></label><label className="labor-check"><input name="active" type="checkbox" defaultChecked={e?.active}/>Empleado activo (el historial se conserva al desactivar)</label></div>}
 {mode === 'overtime' && <><label>Tramo<select name="shift_id" required>{data?.shifts.filter(s => s.ends_at).map(s => <option key={s.id} value={s.id}>{data.employees.find(e => e.id === s.employee_id)?.name} · {dateTime(s.starts_at)}</option>)}</select></label><label>Concepto<select name="category"><option value="extra">Extraordinarias reconocidas</option><option value="complementary">Complementarias pactadas</option><option value="paid">Abonadas</option><option value="rest">Compensadas con descanso</option></select></label><label>Minutos<input name="minutes" type="number" required min="1" step="0.01"/></label><p>Registra aparte el descanso compensatorio mediante una ausencia; esta anotación documenta su liquidación.</p></>}
 <label>Motivo justificativo<textarea name="reason" required minLength={3} maxLength={2000}/></label>
 </Form>;
}
function timeValue(n:number){return `${Math.floor((n%1440)/60).toString().padStart(2,'0')}:${(n%60).toString().padStart(2,'0')}`}
function timeMinutes(v:string){const [h,m]=v.split(':').map(Number);return h*60+m}

function localInput(v?:string|null){if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
