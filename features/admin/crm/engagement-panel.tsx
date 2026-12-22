"use client"
import { useState } from 'react'
import { useAdmin } from '../shared/state/admin-context'
import { useDemo } from '../shared/state/provider'
import { dateES, euro, quoteTotals, today } from '../shared/state/model'
import { documentNumber } from '../shared/utils/document-number'
import { uploadEngagementPDF, engagementPDFLink } from './files-actions'
import type { Engagement } from './pipeline'

export function EngagementPanel({ row, addQuote }: {row:Engagement;addQuote:()=>void}) {
 const a=useAdmin();const {refreshCRM}=useDemo()
 const [upload,setUpload]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState('')
 const files=(a.state.engagementFiles||[]).filter(f=>f.engagementId===row.id)
 return <section className="engagement-dossier">
  <header><div><span className="dossier-eyebrow">ENCARGO DEL CLIENTE</span><h3>{row.title}</h3><p>{row.phase} · {row.quotes.length} {row.quotes.length===1?"presupuesto propio":"presupuestos propios"} · {files.length} PDF adjuntos</p></div>{row.job&&<button className="a-button secondary" onClick={()=>a.nav('Obras','',row.job!.id)}>Ver obra</button>}</header>
  <div className="dossier-columns"><div><h4>Presupuestos de la empresa</h4><p>Documentos preparados por Germans Moya.</p>{row.quotes.map(q=><button key={q.id} className="dossier-document" onClick={()=>a.nav('Presupuestos',q.id)}><span className="dossier-file-icon">GM</span><span><strong>{q.title}</strong><small>{documentNumber(q.code)} · {q.status}</small></span><strong>{euro(quoteTotals(q).total)}</strong></button>)}<button className="a-button secondary" onClick={addQuote}>Añadir presupuesto propio</button></div>
   <div><h4>PDF y documentación de referencia</h4><p>PDF originales de referencia. No se suman al importe contratado.</p>{files.map(f=><button className="dossier-document" key={f.id} disabled={pending} onClick={async()=>{setPending(true);setError('');try{window.location.assign(await engagementPDFLink(f.id))}catch(e){setError(e instanceof Error?e.message:'No se ha podido descargar.')}finally{setPending(false)}}}><span className="dossier-file-icon">PDF</span><span><strong>{f.title}</strong><small>{f.author} · {dateES(f.date)} · {(f.size/1024/1024).toFixed(1)} MB</small></span><span>Descargar</span></button>)}{!files.length&&<div className="dossier-empty">Todavía no hay PDF adjuntos.</div>}{row.engagement&&<button className="a-button secondary" onClick={()=>setUpload(!upload)}>{upload?'Cerrar formulario':'Adjuntar PDF externo'}</button>}</div></div>
  {upload&&<form className="dossier-upload" onSubmit={async e=>{e.preventDefault();const form=new FormData(e.currentTarget);form.set('engagementId',row.id);setPending(true);setError('');try{await uploadEngagementPDF(form);await refreshCRM(["files"]);setUpload(false)}catch(e){setError(e instanceof Error?e.message:'No se ha guardado.')}finally{setPending(false)}}}><label>Título del documento<input name="title" required maxLength={150}/></label><label>Autor / empresa / aparejador<input name="author" required maxLength={150}/></label><label>Fecha del documento<input name="date" type="date" required defaultValue={today()}/></label><label>PDF (hasta 10 MB)<input name="file" type="file" required accept="application/pdf"/></label><button className="a-button" disabled={pending}>{pending?'Guardando…':'Guardar documento'}</button></form>}
  {error&&<p role="alert">{error}</p>}
 </section>
}
