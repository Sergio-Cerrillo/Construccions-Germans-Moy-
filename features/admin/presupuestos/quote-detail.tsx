"use client"
import { DocumentAction } from '../shared/ui/document-action'
import { ReceiptText } from 'lucide-react'
import { DocumentEditor,DocumentEditorSection,DocumentTotals } from '../shared/ui/document-editor'
import { useId,useMemo,useState } from 'react'
import { Plus, Trash2, ArrowUp, ArrowDown, Check } from 'lucide-react'
import type { Quote, Line } from './types'
import { quoteSections, normalizeQuoteSections } from './sections'
import { useActions } from '../shared/hooks/use-actions'
import { euro, quoteTotals } from '../shared/state/model'
import { editableDocumentNumber } from '../shared/utils/document-number'

import { QuoteDeleteButton } from './quote-delete-button'

export function QuoteDetail({quote,resetSelection}: {quote:Quote;resetSelection:()=>void}) {
 const a=useActions(),formId=useId()
 const saved=useMemo(()=>normalizeQuoteSections({...structuredClone(quote),code:editableDocumentNumber(quote.code)}),[quote])
 const [draft,setDraft]=useState(()=>structuredClone(saved))
 const dirty=JSON.stringify(draft)!==JSON.stringify(saved)
 const [pending,setPending]=useState(false),[error,setError]=useState('')
 const accepted=quote.status==='Aceptado';const totals=quoteTotals(draft);const groups=quoteSections(draft)
 const client=a.state.leads.find(l=>l.id===quote.leadId)
 const lineChange=(id:string,change:Partial<Line>)=>setDraft(d=>({...d,lines:d.lines.map(l=>l.id===id?{...l,...change}:l)}))
 const addLine=(chapter:string)=>setDraft(d=>({...d,lines:[...d.lines,{id:crypto.randomUUID(),chapter,title:'',qty:1,unit:'ud',cost:0,price:0,discount:0}]}))
 const move=(index:number,delta:number)=>{const sections=[...draft.sections!];[sections[index],sections[index+delta]]=[sections[index+delta],sections[index]];setDraft({...draft,sections,lines:sections.flatMap(s=>draft.lines.filter(l=>l.chapter===s.id))})}
 const run=async(accept=false)=>{if(pending)return;setPending(true);setError('');try{const ok=await a.dispatch(accepted?{type:'quote.number',id:quote.id,code:draft.code||'',notes:draft.notes||''}:accept?{type:'quote.accept',id:quote.id,quote:draft}:{type:'quote.save',quote:{...draft,lines:groups.flatMap(s=>s.lines)}});if(!ok)setError('No se ha guardado. Revisa el aviso y los datos.')}finally{setPending(false)}}
 return <DocumentEditor kind="Presupuesto" title="Modificar presupuesto" reference={draft.code} party={client?.name} total={totals.total} dirty={dirty} pending={pending} locked={accepted} formId={formId} onClose={resetSelection} canSave={dirty} pdfHref={`/api/presupuestos/${quote.id}/pdf`} actions={<>
 <QuoteDeleteButton quote={quote} disabled={pending} onDeleted={resetSelection}/>
 {!accepted&&<button form={formId} className="a-button secondary" type="button" disabled={pending} onClick={e=>{if(e.currentTarget.form?.reportValidity())void run(true)}}><Check size={17}/> Guardar y aceptar</button>}
 </>}>
  <div className="quote-assignment"><div><strong>{client?`Guardado en la ficha de ${client.name}`:'Presupuesto sin asignar'}</strong><p>{client?'Puedes descargarlo o preparar una factura para este cliente.':'Puedes descargar el PDF o asociarlo a un cliente cuando lo necesites.'}</p></div>{!client?<button type="button" className="a-button secondary" disabled={pending||dirty} onClick={()=>a.edit({title:'Asignar presupuesto a cliente',description:'El documento aparecerá en la ficha del cliente seleccionado.',fields:[{name:'leadId',label:'Cliente',options:[{value:'',label:'Selecciona un cliente'},...a.state.leads.map(l=>({value:l.id,label:l.name}))]}],submit:'Guardar en su ficha',onSubmit:v=>a.dispatch({type:'quote.assign',id:quote.id,leadId:v.leadId})})}>Asignar a un cliente</button>:quote.lines.length>0&&<DocumentAction label="Crear factura" icon={ReceiptText} emphasis disabled={pending||dirty} onClick={()=>a.openInvoice(undefined,undefined,{leadId:client.id,quoteId:quote.id})}/>}</div>
  <form id={formId} onSubmit={e=>{e.preventDefault();void run()}}><fieldset disabled={pending}>
   <DocumentEditorSection title="Datos del documento" description="Referencia, nombre del trabajo e impuestos.">
   <div className="document-editor-meta"><label>Número de presupuesto<input required maxLength={50} value={draft.code||''} onChange={e=>setDraft({...draft,code:e.target.value})}/></label><label>Nombre del trabajo<input disabled={accepted} required maxLength={150} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label><label>IVA (%)<input disabled={accepted} required type="number" min={0} max={100} step=".01" value={draft.tax} onChange={e=>setDraft({...draft,tax:Number(e.target.value)})}/></label></div>
   </DocumentEditorSection>
   <DocumentEditorSection title="Partidas" description="Organiza los trabajos en secciones y revisa sus importes."><div className="quote-sections">{groups.map((section,index)=><section className="quote-section" key={section.id}>
    <header><div><span>SECCIÓN {String(index+1).padStart(2,'0')}</span><input aria-label={`Título de sección ${index+1}`} required maxLength={150} disabled={accepted} value={section.title} onChange={e=>setDraft({...draft,sections:draft.sections!.map(s=>s.id===section.id?{...s,title:e.target.value}:s)})}/></div><div className="quote-section-actions"><strong>{euro(section.lines.reduce((sum,l)=>sum+l.qty*l.price*(1-(l.discount||0)/100),0))}</strong>{!accepted&&<><button type="button" disabled={index===0} aria-label={`Subir sección ${index+1}`} onClick={()=>move(index,-1)}><ArrowUp size={16}/></button><button type="button" disabled={index===groups.length-1} aria-label={`Bajar sección ${index+1}`} onClick={()=>move(index,1)}><ArrowDown size={16}/></button><button type="button" aria-label={`Eliminar sección vacía ${index+1}`} disabled={section.lines.length>0} onClick={()=>setDraft({...draft,sections:draft.sections!.filter(s=>s.id!==section.id)})}><Trash2 size={16}/></button></>}</div></header>
    {section.lines.length?<div className="document-editor-table"><table aria-label={`Partidas de ${section.title}`}><thead><tr><th>Descripción</th><th>Cantidad</th><th>Unidad</th><th>Coste interno</th><th>Precio / unidad</th><th>Dto. %</th><th>Importe</th>{!accepted&&<th>Quitar</th>}</tr></thead><tbody>{section.lines.map((l,i)=><tr key={l.id}><td><textarea aria-label={`Descripción ${section.title} fila ${i+1}`} rows={2} required maxLength={2000} disabled={accepted} value={l.title} onChange={e=>lineChange(l.id,{title:e.target.value})}/></td>{(['qty','unit','cost','price','discount'] as const).map(key=><td key={key}><input aria-label={`${({qty:'Cantidad',unit:'Unidad',cost:'Coste interno',price:'Precio',discount:'Descuento'})[key]} ${section.title} fila ${i+1}`} disabled={accepted} required type={key==='unit'?'text':'number'} min={key==='qty'?.0001:0} max={key==='discount'?100:undefined} maxLength={key==='unit'?30:undefined} step={key==='qty'?'.0001':'.01'} value={l[key]??0} onChange={e=>lineChange(l.id,{[key]:key==='unit'?e.target.value:Number(e.target.value)})}/></td>)}<td>{euro(l.qty*l.price*(1-(l.discount||0)/100))}</td>{!accepted&&<td><button type="button" aria-label={`Quitar partida ${i+1} de ${section.title}`} onClick={()=>setDraft({...draft,lines:draft.lines.filter(x=>x.id!==l.id)})}><Trash2 size={16}/></button></td>}</tr>)}</tbody></table></div>:<p className="dossier-empty">Añade las partidas que pertenecen a este título.</p>}
    {!accepted&&<button className="a-link quote-add-row" type="button" onClick={()=>addLine(section.id)}><Plus size={15}/> Añadir partida a esta sección</button>}
   </section>)}</div>
   {!accepted&&<button type="button" className="a-button secondary" onClick={()=>{const id=crypto.randomUUID();setDraft({...draft,sections:[...draft.sections!,{id,title:'Nueva sección'}]})}}><Plus size={16}/> Añadir título / sección</button>}
   </DocumentEditorSection>
   <DocumentEditorSection title="Observaciones" description="Este texto se incluye en el PDF. Si está vacío, no aparecerá."><div className="quote-notes-editor"><label>Observaciones del presupuesto<textarea rows={4} maxLength={5000} value={draft.notes||''} onChange={e=>setDraft({...draft,notes:e.target.value})} placeholder="Condiciones, aclaraciones o detalles que quieras incluir en el PDF."/></label></div>
   </DocumentEditorSection>
   <DocumentEditorSection title="Resumen"><DocumentTotals {...totals} discount={draft.discount} disabled={accepted} onDiscountChange={discount=>setDraft({...draft,discount})}/><p className="document-editor-help">Coste interno previsto: {euro(totals.cost)}. No aparece en el PDF del cliente.</p></DocumentEditorSection>
   </fieldset>{error&&<p className="document-editor-error" role="alert">{error}</p>}
  </form>
 </DocumentEditor>
}
