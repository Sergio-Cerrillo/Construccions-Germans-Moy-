"use client"
import {useEffect,useId,useRef,useState} from 'react'
import {X} from 'lucide-react'
import {useLabor} from './provider'
export function LaborDialog({title,subtitle,close,children}:{title:string;subtitle?:string;close:()=>void;children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null),id=useId(),{busy,error}=useLabor(),[dirty,setDirty]=useState(false),[discard,setDiscard]=useState(false)
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;ref.current?.showModal();return()=>{ref.current?.close();previous?.focus()}},[])
 function requestClose(){if(busy)return;if(dirty){setDiscard(true);return}close()}
 return <dialog ref={ref} className="labor-dialog" aria-labelledby={id} onCancel={e=>{e.preventDefault();requestClose()}} onClick={e=>{if(e.target===e.currentTarget)requestClose()}}>
 <div className="labor-dialog-shell"><header className="labor-dialog-heading"><div><h2 id={id}>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button className="labor-icon-button" type="button" disabled={busy} onClick={requestClose} aria-label="Cerrar detalle"><X size={20}/></button></header>
 {discard?<div className="labor-discard" role="alert"><h3>Hay cambios sin guardar</h3><p>Puedes seguir editando o cerrar este formulario.</p><div className="a-action-row"><button className="a-button" onClick={()=>setDiscard(false)}>Seguir editando</button><button className="a-button secondary" onClick={close}>Descartar cambios</button></div></div>:<div className="labor-dialog-body" onInput={()=>setDirty(true)}>{error&&<p className="labor-error" role="alert">{error}</p>}{children}</div>}
 </div></dialog>
}
