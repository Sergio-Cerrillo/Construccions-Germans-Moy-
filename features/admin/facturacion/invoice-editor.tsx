"use client"
import { useId,useState } from 'react'
import { Plus,Trash2 } from 'lucide-react'
import { useAdmin } from '../shared/state/admin-context'
import { euro,today } from '../shared/state/model'
import { DocumentEditor,DocumentEditorSection,DocumentTotals } from '../shared/ui/document-editor'
import { draftFromJob,draftFromQuote,invoiceDraftTotals } from './draft'
import type { InvoiceDraft,InvoiceLine } from './types'

type Props={jobId?:string;invoiceId?:string;leadId?:string;quoteId?:string;kind?:'outgoing'|'incoming';close:()=>void}
export function InvoiceEditor({jobId,invoiceId,leadId,quoteId,kind='outgoing',close}:Props){
 const a=useAdmin(),formId=useId()
 const initial=a.state.invoices.find(i=>i.id===invoiceId),initialJob=a.state.jobs.find(j=>j.id===jobId)
 const [draft,setDraft]=useState<InvoiceDraft>(()=>initial?.draft?structuredClone(initial.draft):initialJob?draftFromJob(initialJob,a.state.quotes.find(q=>q.id===initialJob.quoteId),today(),a.state.quotes):draftFromQuote(a.state.quotes.find(q=>q.id===quoteId),today(),leadId,kind))
 const [baseline,setBaseline]=useState(()=>JSON.stringify(draft))
 const [pending,setPending]=useState(false),[error,setError]=useState('')
 const existing=a.state.invoices.find(i=>i.id===(invoiceId||draft.id))
 const locked=Boolean(existing&&existing.status!=='draft'),dirty=JSON.stringify(draft)!==baseline
 const totals=invoiceDraftTotals(draft),job=a.state.jobs.find(j=>j.id===draft.jobId)
 const client=a.state.leads.find(l=>l.id===(draft.leadId||job?.leadId)),incoming=draft.kind==='incoming'
 const changeLine=(id:string,changes:Partial<InvoiceLine>)=>setDraft(d=>({...d,lines:d.lines.map(l=>l.id===id?{...l,...changes}:l)}))
 const save=async()=>{
  if(pending)return;setPending(true);setError('')
  try{
   const ok=await a.dispatch(locked?{type:'invoice.notes',id:existing!.id,notes:draft.notes||''}:{type:'invoice.save',draft})
   if(ok){if(!existing)close();else setBaseline(JSON.stringify(draft))}else setError('No se han guardado los cambios. Revisa los datos y el aviso.')
  }catch(e){setError(e instanceof Error?e.message:'No se han podido guardar los cambios.')}finally{setPending(false)}
 }
 return <DocumentEditor isNew={!existing} kind="Factura" title={existing?'Modificar factura':incoming?'Registrar gasto':'Nueva factura'} reference={draft.code} party={incoming?draft.supplierName||'Sin proveedor asignado':client?.name} total={totals.total} dirty={dirty} pending={pending} locked={locked} formId={formId} onClose={close} canSave={!existing||dirty} pdfHref={existing?`/api/facturas/${existing.id}/pdf`:undefined}>
 <form id={formId} onSubmit={e=>{e.preventDefault();void save()}}><fieldset disabled={pending}>
 <fieldset disabled={locked}>
 <DocumentEditorSection title="Datos del documento" description="Referencia, destinatario y fechas."><div className="document-editor-meta">
 <label>Número de factura<input required maxLength={50} value={draft.code} onChange={e=>setDraft({...draft,code:e.target.value})}/></label>
 {incoming?<label>Proveedor<input required maxLength={150} value={draft.supplierName||''} onChange={e=>setDraft({...draft,supplierName:e.target.value})}/></label>:<label>Cliente<select required value={draft.leadId||job?.leadId||''} disabled={Boolean(draft.quoteId)} onChange={e=>setDraft({...draft,leadId:e.target.value})}><option value="">Selecciona un cliente</option>{a.state.leads.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
 <label className="document-editor-wide">Concepto<input required maxLength={200} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
 <label>Fecha<input type="date" required value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label><label>Vencimiento<input type="date" required value={draft.due} onChange={e=>setDraft({...draft,due:e.target.value})}/></label>
 </div></DocumentEditorSection>
 <DocumentEditorSection title="Partidas" description="Descripciones e importes del documento."><div className="document-editor-table"><table aria-label="Partidas de la factura"><thead><tr><th>Descripción</th><th>Cantidad</th><th>Unidad</th><th>Precio / unidad</th><th>Dto. %</th><th>IVA %</th><th>Importe</th>{!locked&&<th>Quitar</th>}</tr></thead><tbody>{draft.lines.map((line,index)=><tr key={line.id}><td><textarea aria-label={`Descripción fila ${index+1}`} rows={2} required maxLength={2000} value={line.title} onChange={e=>changeLine(line.id,{title:e.target.value})}/></td>{(['qty','unit','price','discount','tax'] as const).map(key=><td key={key}><input aria-label={`${({qty:'Cantidad',unit:'Unidad',price:'Precio',discount:'Descuento',tax:'IVA'})[key]} fila ${index+1}`} required type={key==='unit'?'text':'number'} step={key==='qty'?'.0001':'.01'} min={key==='qty'?.0001:0} max={key==='discount'||key==='tax'?100:undefined} maxLength={key==='unit'?30:undefined} value={line[key]} onChange={e=>changeLine(line.id,{[key]:key==='unit'?e.target.value:Number(e.target.value)})}/></td>)}<td className="document-editor-line-total">{euro(line.qty*line.price*(1-line.discount/100))}</td>{!locked&&<td><button className="a-icon-button" type="button" disabled={draft.lines.length===1} aria-label={`Quitar partida ${index+1}`} onClick={()=>setDraft({...draft,lines:draft.lines.filter(l=>l.id!==line.id)})}><Trash2 size={17}/></button></td>}</tr>)}</tbody></table></div>
 {!locked&&<button type="button" className="a-button secondary document-editor-add" onClick={()=>setDraft({...draft,lines:[...draft.lines,{id:crypto.randomUUID(),title:'',qty:1,unit:'ud',price:0,discount:0,tax:draft.lines[0]?.tax??21}]})}><Plus size={17}/> Añadir partida</button>}

 </DocumentEditorSection></fieldset>
 <DocumentEditorSection title="Observaciones" description="Este texto se incluye en el PDF. Si está vacío, no aparecerá."><label>Observaciones de la factura<textarea rows={4} maxLength={5000} value={draft.notes||''} onChange={e=>setDraft({...draft,notes:e.target.value})} placeholder="Aclaraciones o detalles del documento."/></label></DocumentEditorSection>
 <DocumentEditorSection title="Resumen"><DocumentTotals {...totals} discount={draft.discount} disabled={locked} onDiscountChange={discount=>setDraft({...draft,discount})}/></DocumentEditorSection>
 </fieldset>{error&&<p className="document-editor-error" role="alert">{error}</p>}</form>
 </DocumentEditor>
}
