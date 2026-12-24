import type { CalendarEvent } from '../agenda/types';
export type Day = {
    employee_id: string;
    day: string;
    timezone: string;
    cutoff?: string;
    planned: number;
    justified: number;
    justified_paid:number;justified_unpaid:number;
    expected: number;
    worked: number;
    breaks: number;
    paid_breaks: number;
    difference: number;
    extra: number;
    complementary: number;
    ordinary: number;
    night: number;
    holiday_worked: number;
    holiday: boolean;
    issues: string[];
};
export type Employee = {
    can_delete: boolean;
    deleted_at: string | null;
    updated_at: string;
    id: string;
    name: string;
    title: string | null;
    department: string | null;
    team: string | null;
    workplace: string | null;
    hired_on: string | null;
    left_on: string | null;
    active: boolean;
    profile_id: string | null;
    live: Day;
    last_event: string | null;
    open_shift: Shift | null;
    closed_shift?: Pick<Shift, 'id' | 'missing_out'> | null;
};
export type Break = {
    id: string;
    starts_at: string;
    ends_at: string | null;
    paid: boolean;
};
export type Correction = {
    id: string;
    shift_id: string;
    break_id: string | null;
    previous_start: string;
    previous_end: string | null;
    corrected_start: string | null;
    corrected_end: string | null;
    reason: string;
    created_at: string;
};
export type Shift = {
    id: string;
    employee_id: string;
    starts_at: string;
    ends_at: string | null;
    timezone: string;
    source: string;
    missing_out?: boolean;
    cutoff?: string;
    schedule_snapshot?: {
        paid_break?: boolean;
    };
    break_open?: boolean;
    breaks: Break[];
    corrections: Correction[];
};
export type Absence = {
    id: string;
    starts_on: string;
    ends_on: string;
    starts_at: string | null;
    ends_at: string | null;
    kind: string;
    status: string;
    units: number;
    paid: boolean;
};
export type LaborRequest = {
    proposal?:{start:string;end:string;reason:string};
    id: string;
    employee_id: string;
    kind: string;
    status: string;
    reason: string;
    resolution: string | null;
    created_at: string;
    reviewed_at: string | null;
    absence: Absence | null;
    shift_id: string | null;
    target_id: string | null;
    payload: Record<string, string>;
};
export type Schedule = {
    id: string;
    employee_id: string;
    valid_from: string;
    timezone: string;
    week: Record<string, number[][]>;
    contract_kind: string;
    annual_hours: number | null;
    vacation_days: number;
    vacation_basis: string;
    agreement: string | null;
    paid_break: boolean;
    reason: string;
};
export type Ledger = {
    id: string;
    employee_id: string;
    period: number;
    amount: number;
    kind: string;
    reason: string;
    request_id: string | null;
    created_at: string;
};
export type LaborData = {
    server_now: string;
    admin: boolean;
    self_id: string | null;
    employees: Employee[];
    days: Day[];
    shifts: Shift[];
    requests: LaborRequest[];
    schedules: Schedule[];
    ledger: Ledger[];
    holidays: {
        id: string;
        day: string;
        name: string;
        employee_id: string | null;
    }[];
    notifications: {
        id: string;
        message: string;
        created_at: string;
    }[];
    audit: {
        id: string;
        employee_id: string;
        actor_id: string;
        entity: string;
        operation: string;
        occurred_at: string;
        before_data: unknown;
        after_data: unknown;
    }[];
    overtime: {
        id: string;
        shift_id: string;
        category: string;
        minutes: number;
        reason: string;
    }[];
    agenda: CalendarEvent[];
    conflicts: {
        job_id: string;
        title: string;
        employee_id: string;
        absence_id: string;
    }[];
};
export const statuses: Record<string, string> = { pending: 'Pendiente', review: 'En revisión', documentation: 'Pendiente de documentación', approved: 'Aprobada', rejected: 'Rechazada', cancelled: 'Cancelada', communicated: 'Comunicada' };
export const kinds: Record<string, string> = { holiday: 'Vacaciones', sick: 'Baja médica', personal: 'Permiso laboral', other: 'Ausencia no retribuida', correction: 'Corrección de fichaje', cancellation: 'Cancelación de autorización' };
export function duration(minutes: number) { const n = Math.round(Math.abs(minutes)); return `${minutes < 0 ? '−' : ''}${Math.floor(n / 60)} h ${String(n % 60).padStart(2, '0')} min`; }
