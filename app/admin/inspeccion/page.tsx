import { getPrivateSession } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import { loadReportGrants } from '@/features/admin/laboral/actions';
import Link from 'next/link';
export default async function InspectionPage() {
    if (!await getPrivateSession())
        redirect('/login');
    const grants = (await loadReportGrants()).filter(grant => !grant.revoked_at && Date.parse(grant.expires_at) > Date.now());
    return <main className="moya-admin"><section className="a-page"><h1>Consulta autorizada de registros horarios</h1><p>Acceso de lectura limitado al empleado, periodo y caducidad concedidos.</p><Link href="/admin">Volver al área privada</Link>{!grants.length && <p>No tienes autorizaciones de consulta.</p>}{grants.map(g => { const q = new URLSearchParams({ from: g.from_day, to: g.to_day, employee: g.employee_id, grant: g.id, kind: 'records' }); return <article className="client-section" key={g.id}><h2>{g.from_day} – {g.to_day}</h2><p>{g.reason} · Caduca {new Date(g.expires_at).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}</p><div className="a-action-row"><a className="a-button" href={`/api/laboral/export?${q}&format=pdf`}>Consultar PDF</a><a className="a-button secondary" href={`/api/laboral/export?${q}&format=csv`}>Descargar CSV</a></div></article>; })}</section></main>;
}
