"use client"
import { useState } from 'react'
import { useAdmin } from '../shared/state/admin-context'
import { useDemo } from '../shared/state/provider'
import { uploadEngagementPDF,engagementPDFLink } from './files-actions'
import { localDate } from '../agenda/calendar'
import { dateES } from '../shared/state/model'
import { FileText,Upload } from 'lucide-react'
export function ClientAttachments({leadId,initiallyOpen=false}:{leadId:string;initiallyOpen?:boolean}) {
 const a=useAdmin(),{refreshCRM}=useDemo()
 const [open,setOpen]=useState(initiallyOpen),[pending,setPending]=useState(false),[error,setError]=useState('')
 const engagements=new Set(a.state.engagements?.filter(e=>e.leadId===leadId).map(e=>e.id))
 const files=(a.state.engagementFiles||[]).filter(f=>engagements.has(f.engagementId))
 return <section className="client-section"><header><div><h2>Presupuestos externos y documentos</h2><p>PDF recibidos, guardados en esta ficha.</p></div><button className="a-button secondary" onClick={()=>setOpen(!open)}><Upload size={18}/> {open?'Cerrar formulario':'Adjuntar PDF externo'}</button></header>
 {open&&<form className="client-upload" onSubmit={async e=>{e.preventDefault();if(pending)return;const form=new FormData(e.currentTarget);form.set('leadId',leadId);setPending(true);setError('');try{await uploadEngagementPDF(form);await refreshCRM(['files','engagements','clients']);setOpen(false)}catch(e){setError(e instanceof Error?e.message:'No se ha guardado el archivo.')}finally{setPending(false)}}}><label>Título<input name="title" required maxLength={150}/></label><label>Autor o empresa<input name="author" defaultValue="Documento externo" required maxLength={150}/></label><label>Fecha<input name="date" type="date" defaultValue={localDate(new Date())} required/></label><label>PDF (máximo 10 MB)<input name="file" type="file" accept="application/pdf" required/></label><button className="a-button" disabled={pending}>{pending?'Subiendo…':'Guardar PDF en la ficha'}</button></form>}
 {error&&<p role="alert" className="p-error">{error}</p>}
 {files.map(f=><div className="client-document" key={f.id}><FileText size={22}/><div><strong>{f.title}</strong><small>PDF externo · {dateES(f.date)} · {f.author}</small></div><button className="a-button secondary" disabled={pending} onClick={async()=>{setPending(true);setError('');try{window.location.assign(await engagementPDFLink(f.id))}catch(e){setError(e instanceof Error?e.message:'No se ha podido descargar.')}finally{setPending(false)}}}>Descargar</button></div>)}
 {!files.length&&!open&&<p className="client-empty">Todavía no hay documentos externos.</p>}
 </section>
}
