"use client";
import { LoadingLogo } from "@/features/admin/shared/ui/loading-logo"
import { ArrowUpRight, BriefcaseBusiness, CalendarDays, ClipboardList, UserCheck, UserRoundMinus } from 'lucide-react';
import { Panel } from '../shared/ui/panel';
import { useLabor } from './provider';

export function WorkforceSummary({ onNavigate }: { onNavigate: (s: string) => void }) {
    const { data, error } = useLabor();
    if (!data)
        return <Panel title="Estado de la plantilla">{error ? <p role="alert">{error}</p> : <LoadingLogo label="Cargando plantilla…" compact />}</Panel>;
    const staff = data.employees.filter(e => e.active);
    const pending = data.requests.filter(r => ['pending', 'review', 'documentation'].includes(r.status)).length;
    const vacation = new Set(data.agenda.filter(a => a.kind === 'Vacaciones' && a.start <= data.server_now && a.end >= data.server_now).map(a => a.employeeId));
    const metrics = [
        { label: 'Trabajando', value: staff.filter(e => e.open_shift && !e.open_shift.break_open).length, detail: 'Jornada en curso', icon: BriefcaseBusiness, tone: 'working' },
        { label: 'Disponibles', value: staff.filter(e => e.live.expected > 0 && e.live.justified < e.live.planned).length, detail: 'Según planificación', icon: UserCheck, tone: 'available' },
        { label: 'De vacaciones', value: vacation.size, detail: 'Vacaciones en curso', icon: CalendarDays, tone: 'vacation' },
        { label: 'Ausentes', value: staff.filter(e => e.live.justified > 0 && !vacation.has(e.id)).length, detail: 'Ausencia justificada', icon: UserRoundMinus, tone: 'absent' },
    ];
    return <Panel title="Estado de la plantilla" subtitle="Actividad y disponibilidad del equipo" action={<button className="a-link" onClick={() => onNavigate('Control de empleados')}>Ver equipo <ArrowUpRight size={16} aria-hidden="true" /></button>}>
        <dl className="workforce-overview">{metrics.map(({ label, value, detail, icon: Icon, tone }) => <div className={`workforce-indicator ${tone}`} key={label}>
            <dt><span className="workforce-indicator-icon"><Icon size={21} strokeWidth={1.7} aria-hidden="true" /></span>{label}</dt>
            <dd><strong>{value}</strong><span>{detail}</span></dd>
        </div>)}</dl>
        <button type="button" className={`workforce-requests${pending ? ' has-pending' : ''}`} onClick={() => onNavigate('Autorizaciones')}>
            <span className="workforce-request-icon"><ClipboardList size={21} aria-hidden="true" /></span>
            <span className="workforce-request-copy"><strong>Solicitudes pendientes</strong><small>{pending ? 'Accede para revisar y gestionar las solicitudes' : 'Todo al día. No hay solicitudes por revisar'}</small></span>
            <span className="workforce-request-count">{pending}</span><ArrowUpRight size={18} aria-hidden="true" />
        </button>
    </Panel>;
}
