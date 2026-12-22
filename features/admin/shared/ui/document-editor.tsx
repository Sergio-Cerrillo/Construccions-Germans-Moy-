"use client"
import { useEffect,useId,useRef,useState,type ReactNode } from 'react'
import { Download,FileText,LockKeyhole,Save,X } from 'lucide-react'
import { euro } from '../state/model'

type Props={kind:'Presupuesto'|'Factura';title:string;reference?:string;party?:string;total:number;dirty:boolean;pending:boolean;locked?:boolean;formId:string;onClose:()=>void;children:ReactNode;actions?:ReactNode;pdfHref?:string;canSave?:boolean;isNew?:boolean}
/** Both document editors share their dialog lifecycle, navigation, save bar and reading rhythm. */
export function DocumentEditor({kind,title,reference,party,total,dirty,pending,locked=false,formId,onClose,children,actions,pdfHref,canSave=true,isNew=false}:Props){
 const ref=useRef<HTMLDialogElement>(null),titleId=useId(),descriptionId=useId()
 const [confirmClose,setConfirmClose]=useState(false)
 const close=()=>{if(pending)return;if(dirty){setConfirmClose(true);return}onClose()}
 useEffect(()=>{
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null
  const overflow=document.body.style.overflow
  ref.current?.showModal();document.body.style.overflow='hidden'
  return()=>{ref.current?.close();document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus()}
 },[])
 useEffect(()=>{if(!dirty)setConfirmClose(false)},[dirty])
 return <dialog ref={ref} className="document-editor" aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
 <div className="document-editor-frame">
 <header className="document-editor-header"><div className="document-editor-identity"><span className="document-editor-icon"><FileText size={23}/></span><div><p>{kind}</p><h2 id={titleId}>{title}</h2></div></div><div className="document-editor-header-actions"><span className={`document-editor-save-state ${dirty?'is-dirty':''}`} role="status">{pending?'Guardando…':dirty?'Cambios sin guardar':isNew?'Documento nuevo':'Sin cambios pendientes'}</span>{pdfHref&&<a className="document-action" href={pdfHref} title="Descargar la última versión guardada"><Download size={17} aria-hidden="true"/> PDF</a>}<button className="document-editor-close" type="button" onClick={close} disabled={pending} aria-label={`Cerrar ${kind.toLowerCase()}`}><X size={22}/></button></div></header>
 <div className="document-editor-context"><div><span>{reference||'Sin referencia'}</span><strong>{party||'Sin cliente asignado'}</strong><p id={descriptionId}>{locked?'Los datos económicos están protegidos. Puedes modificar las observaciones.':'Modifica los datos, revisa las partidas y guarda los cambios.'}</p></div><div className="document-editor-amount"><span>Total del documento</span><strong>{euro(total)}</strong></div></div>
 {locked&&<div className="document-editor-lock"><LockKeyhole size={17}/> Los importes se conservan para proteger el documento y sus movimientos.</div>}
 <div className="document-editor-body">{children}</div>
 <footer className="document-editor-footer">{confirmClose?<div className="document-editor-discard" role="alert"><p>Hay cambios sin guardar. ¿Quieres descartarlos?</p><div><button className="a-button secondary" type="button" disabled={pending} onClick={()=>setConfirmClose(false)}>Seguir modificando</button><button className="a-button danger" type="button" disabled={pending} onClick={()=>{if(!pending)onClose()}}>Descartar cambios</button></div></div>:<><button className="a-button secondary" type="button" onClick={close} disabled={pending}>{dirty?'Cancelar':'Cerrar'}</button><div className="document-editor-footer-actions">{actions}<button className="a-button" type="submit" form={formId} disabled={pending||!canSave}><Save size={17}/>{pending?'Guardando…':'Guardar cambios'}</button></div></>}</footer>
 </div></dialog>
}
export function DocumentEditorSection({title,description,children}:{title:string;description?:string;children:ReactNode}){
 return <section className="document-editor-section"><header><h3>{title}</h3>{description&&<p>{description}</p>}</header>{children}</section>
}
export function DocumentTotals({subtotal,discount,base,tax,total,onDiscountChange,disabled=false}:{subtotal:number;discount:number;base:number;tax:number;total:number;onDiscountChange?:(value:number)=>void;disabled?:boolean}){
 return <div className="document-editor-summary-grid">{onDiscountChange&&<div className="document-editor-discount-control"><label>Descuento general (%)<input aria-label="Descuento general (%)" required type="number" min={0} max={100} step=".01" value={discount} disabled={disabled} onChange={e=>onDiscountChange(Number(e.target.value))}/></label><p>Se aplica al subtotal. El IVA y el total se actualizan al cambiar el porcentaje.</p></div>}<div className="document-editor-totals"><dl><div><dt>Subtotal</dt><dd>{euro(subtotal)}</dd></div>{discount>0&&<div><dt>Descuento general ({discount}%)</dt><dd>{euro(subtotal-base)}</dd></div>}<div><dt>Base imponible</dt><dd>{euro(base)}</dd></div><div><dt>IVA</dt><dd>{euro(tax)}</dd></div><div className="document-editor-grand-total"><dt>Total</dt><dd>{euro(total)}</dd></div></dl></div></div>
}
