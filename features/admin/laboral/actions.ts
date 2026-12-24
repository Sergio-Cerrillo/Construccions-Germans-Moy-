"use server";
import { revalidatePath } from 'next/cache';
import { createHash } from 'node:crypto';
import { getPrivateSession } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { LaborData } from './types';
async function rpc(name: string, args: Record<string, unknown>) {
    if (!await getPrivateSession())
        throw new Error('Tu sesión ha caducado. Vuelve a iniciar sesión.');
    const db = await createClient();
    const { data, error } = await db.rpc(name, args);
    if (error) {
        if (error.code === 'PGRST202' || error.code === '42P01')
            throw new Error('El módulo requiere aplicar la migración 202611260019_workforce.sql.');
        throw new Error(error.message);
    }
    return data;
}
export async function loadLabor(from: string, to: string, employee: string = ''): Promise<LaborData> { return rpc('labor_load', { from_day: from, to_day: to, employee_filter: employee || null }); }
export async function loadLaborAgenda(from: string, to: string) { return rpc('labor_agenda', { from_day: from, to_day: to }); }
export async function clockLabor(action: string, key: string, expected: string | null) { return rpc('labor_clock', { action, key, expected }); }
export async function requestLabor(doc: Record<string, unknown>, key: string) { return rpc('labor_request', { doc, key }); }
export async function resolveLabor(id: string, decision: string, note: string) { return rpc('labor_resolve', { request_id: id, decision, note }); }
export async function configureLabor(action: string, doc: Record<string, unknown>, key: string) { return rpc('labor_config', { action, doc, key }); }
export async function loadLaborSupport() {
    if (!await getPrivateSession())
        throw new Error('Sin acceso');
    const db = await createClient();
    const results = await Promise.all([db.from('labor_permission_rules').select('*').order('valid_from', { ascending: false }), db.from('labor_attachments').select('id,request_id,name,created_at,expires_on').order('created_at', { ascending: false }).limit(200), db.from('labor_deliveries').select('*').order('period', { ascending: false }).limit(100)]);
    for (const r of results)
        if (r.error)
            throw new Error('Aplica también la migración 202611260020_workforce_documents.sql.');
    return { permissions: results[0].data || [], attachments: results[1].data || [], deliveries: results[2].data || [] };
}
export async function supportLabor(action: string, doc: Record<string, unknown>) { return rpc('labor_support', { action, doc }); }
export async function uploadLaborDocument(form: FormData) {
    if (!await getPrivateSession())
        throw new Error('Sin acceso');
    const file = form.get('file'), requestId = String(form.get('request_id') || '');
    if (!(file instanceof File) || file.size < 1 || file.size > 10485760)
        throw new Error('Adjunta un PDF, PNG o JPEG de hasta 10 MB.');
    const bytes = Buffer.from(await file.arrayBuffer()), mime = bytes.subarray(0, 5).toString() === '%PDF-' ? 'application/pdf' : bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'image/png' : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'image/jpeg' : '';
    if (!mime || file.type !== mime)
        throw new Error('El contenido del archivo no coincide con un PDF, PNG o JPEG válido.');
    const db = await createClient();
    const { data: r, error } = await db.from('labor_requests').select('id,employee_id,kind').eq('id', requestId).single();
    if (error || !r || r.kind === 'sick')
        throw new Error('Solicitud no accesible o documento médico no necesario.');
    const path = `${r.employee_id}/${r.id}/${createHash("sha256").update(bytes).digest("hex")}`;
    const { error: uploadError } = await db.storage.from('labor-documents').upload(path, bytes, { contentType: mime, upsert: false });
    if (uploadError && uploadError.message !== 'The resource already exists')
        throw new Error('No se ha guardado el archivo.');
    try {
        await rpc('labor_support', { action: 'attachment', doc: { request_id: r.id, object_path: path, name: file.name, mime_type: mime, size_bytes: file.size } });
    }
    catch (error) {
        await db.storage.from('labor-documents').remove([path]);
        throw error;
    }
}
export async function downloadLaborDocument(id: string) {
    if (!await getPrivateSession())
        throw new Error('Sin acceso');
    const db = await createClient();
    const { data: a, error } = await db.from('labor_attachments').select('object_path,name').eq('id', id).is('deleted_at', null).single();
    if (error || !a)
        throw new Error('Documento no accesible');
    await rpc('labor_support', { action: 'document_access', doc: { id } });
    const { data, error: signedError } = await db.storage.from('labor-documents').createSignedUrl(a.object_path, 60);
    if (signedError || !data)
        throw new Error('No se puede descargar el documento');
    return data.signedUrl;
}
export async function laborRequestHistory(id: string): Promise<{
    at: string;
    actor: string;
    previous: string | null;
    status: string;
    resolution: string | null;
}[]> { return rpc('labor_request_history', { target: id }); }
export async function deleteLaborDocument(id: string, reason: string) {
    if (!await getPrivateSession())
        throw new Error('Sin acceso');
    const db = await createClient();
    const { data: a, error } = await db.from('labor_attachments').select('object_path').eq('id', id).single();
    if (error || !a)
        throw new Error('Documento no accesible');
    // Record the deletion intent first; storage permissions independently require administration.
    await rpc('labor_support', { action: 'delete_attachment', doc: { id, reason } });
    const { error: deleteError } = await db.storage.from('labor-documents').remove([a.object_path]);
    if (deleteError)
        throw new Error('Acceso revocado. La eliminación física sigue pendiente de revisión por administración.');
}
export async function grantLaborReport(doc: Record<string, unknown>) { return rpc('labor_report_access', { doc }); }
export async function loadReportGrants() {
    if (!await getPrivateSession())
        throw new Error('Sin acceso');
    const db = await createClient();
    const { data, error } = await db.from('labor_report_grants').select('*').order('created_at', { ascending: false });
    if (error)
        throw new Error('No se pueden cargar las autorizaciones de consulta.');
    return data || [];
}

export async function loadLaborTemplates():Promise<{id:string;name:string;week:Record<string,number[][]>}[]>{
 if(!await getPrivateSession())throw new Error('Sin acceso');const db=await createClient();const {data,error}=await db.from('labor_schedule_templates').select('id,name,week').order('created_at',{ascending:false});if(error)throw new Error(error.message);return data||[]
}
export async function proposeLaborDates(id:string,start:string,end:string,note:string){return rpc('labor_propose_dates',{target:id,start_day:start,end_day:end,note})}
export async function acceptLaborProposal(id:string,key:string){return rpc('labor_accept_proposal',{target:id,key})}
export async function loadLaborRecipients():Promise<{id:string;name:string}[]>{
 const session=await getPrivateSession()
 if(!session||session.role !== "Dirección")throw new Error('Sin acceso')
 const db=await createClient();const {data,error}=await db.from('profiles').select('id,display_name').eq('active',true).order('display_name')
 if(error)throw new Error('No se han podido cargar las cuentas disponibles.')
 return (data||[]).map(p=>({id:p.id,name:p.display_name}))
}

export async function deleteEmployee(id: string, updatedAt: string) {
    const session = await getPrivateSession()
    if (session?.role !== 'Dirección') return { error: 'Solo Dirección puede eliminar empleados.' }
    if (!id || !updatedAt || !Number.isFinite(Date.parse(updatedAt))) return { error: 'Actualiza la ficha del empleado.' }
    const db = await createClient()
    const { error } = await db.rpc('delete_employee', { p_id: id, p_updated_at: updatedAt })
    if (error) return { error: error.code === 'P0001' ? error.message : 'No se ha podido eliminar el empleado. Comprueba la migración 202612230027_delete_employee.sql.' }
    revalidatePath('/admin')
    return { error: null }
}
