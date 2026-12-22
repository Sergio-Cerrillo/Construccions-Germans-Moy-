import {makeLaborXLSX} from '@/lib/documents/labor-xlsx'
import { getPrivateSession } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { makeLaborPDF } from '@/lib/documents/labor-pdf';
import { laborTables, laborCSV } from '@/features/admin/laboral/export';
import type { LaborData } from '@/features/admin/laboral/types';
export const runtime = 'nodejs';
export async function GET(request: Request) {
    const session = await getPrivateSession();
    if (!session)
        return new Response('Sin acceso', { status: 401 });
    const q = new URL(request.url).searchParams, from = q.get('from'), to = q.get('to'), format = q.get('format') || 'csv', kind = q.get('kind') || 'records';
    if (!from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || !['csv', 'pdf', 'xlsx'].includes(format) || !['records', 'absences', 'audit'].includes(kind))
        return new Response('Parámetros inválidos', { status: 400 });
    if (kind === 'audit' && session.role !== "Dirección")
        return new Response('Sin acceso', { status: 403 });
    const db = await createClient();
    const grant = q.get('grant');
    const { data, error } = grant ? await db.rpc('labor_inspection', { from_day: from, to_day: to, target: q.get('employee'), grant_id: grant }) : await db.rpc('labor_load', { from_day: from, to_day: to, employee_filter: q.get('employee') || null });
    if (error)
        return new Response('No se puede generar el informe. Revisa el periodo (máximo 367 días) y la instalación del módulo.', { status: 400 });
    if (grant && kind !== 'records')
        return new Response('Esta autorización solo permite registros horarios.', { status: 403 });
    if (!grant) {
        const { error: auditError } = await db.rpc('labor_export_access', { ids: (data as LaborData).employees.map(e => e.id), details: { from, to, format, kind } });
        if (auditError)
            return new Response('No se puede registrar la exportación.', { status: 500 });
    }
    const sections = laborTables(data as LaborData, kind);
    const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': `attachment; filename="registro-${kind}-${from}-${to}.${format}"` };
    try {
        if(format==='xlsx')return new Response(makeLaborXLSX(sections),{headers:{...headers,'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}})
        return format === 'csv' ? new Response(laborCSV(sections), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8' } }) : new Response(Buffer.from(await makeLaborPDF(`${from} - ${to}`, sections)), { headers: { ...headers, 'Content-Type': 'application/pdf' } });
    }
    catch {
        return new Response('No se ha podido generar el documento.', { status: 500 });
    }
}
