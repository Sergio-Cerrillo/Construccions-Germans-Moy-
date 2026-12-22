"use client"
import { useEffect,useState } from 'react'
import { Plus, Eye, Pencil } from 'lucide-react'
import { useActions } from '../shared/hooks/use-actions'
import { euro,quoteTotals } from '../shared/state/model'
import { documentNumber } from '../shared/utils/document-number'
import { newClient } from '../crm/client-tools'
import { QuoteDeleteButton } from './quote-delete-button'
import { QuotePreview } from './quote-preview'

export function QuotesView() {
 const a=useActions()
 const [previewId,setPreviewId]=useState('')
 const preview=a.state.quotes.find(quote => quote.id === previewId)
 const [leadId,setLeadId]=useState(a.statusFilter.startsWith('nuevo:')?a.statusFilter.slice(6):'')
 const [code,setCode]=useState(''),[title,setTitle]=useState(''),[pending,setPending]=useState(false),[createdCode,setCreatedCode]=useState('')
 useEffect(()=>{if(a.statusFilter.startsWith('nuevo:')){setLeadId(a.statusFilter.slice(6))}else if(a.statusFilter)a.openQuote(a.statusFilter)},[a.statusFilter,a.openQuote])
 useEffect(()=>{if(!createdCode)return;const q=a.state.quotes.find(q=>q.code===createdCode);if(q){a.openQuote(q.id);setCreatedCode('')}},[createdCode,a.state.quotes,a.openQuote])
 const clients = new Map(a.state.leads.map(client => [client.id, client.name]))
 return <div className="quote-creator-layout"><section className="client-section quote-create-panel"><header><div><h2>Nuevo presupuesto</h2><p>Prepara un documento independiente. Puedes asignarlo a un cliente ahora o más adelante.</p></div></header><form onSubmit={async e=>{e.preventDefault();if(pending)return;setPending(true);try{const ok=await a.dispatch({type:'quote.create',leadId,code,title});if(ok){setCreatedCode(code.trim());setCode('');setTitle('')}}finally{setPending(false)}}}><fieldset disabled={pending}><label>Nombre del trabajo<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={150} placeholder="Por ejemplo, reforma de cocina"/></label><label>Número de presupuesto<input value={code} onChange={e=>setCode(e.target.value)} required maxLength={50} placeholder="Introduce tu referencia"/></label><label>Cliente (opcional)<select value={leadId} onChange={e=>setLeadId(e.target.value)}><option value="">Guardar sin asignar</option>{a.state.leads.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><button className="a-link" type="button" onClick={()=>newClient(a)}>Añadir un cliente nuevo</button><button className="a-button" type="submit"><Plus size={18}/>{pending?'Creando…':'Crear y añadir partidas'}</button></fieldset></form></section><section className="client-section quote-list">
    <header><h2>Presupuestos guardados</h2></header>
    {!a.state.quotes.length && <p className="client-empty">Todavía no hay presupuestos guardados.</p>}
    {a.state.quotes.map(quote => {
        const reference = documentNumber(quote.code)
        const label = `${reference} · ${quote.title}`
        return <article className="quote-list-row" key={quote.id}>
            <div>
                <strong>{quote.title}</strong>
                <small>{reference} · {clients.get(quote.leadId) || 'Sin asignar'} · {euro(quoteTotals(quote).total)}</small>
            </div>
            <div className="quote-list-actions">
                <button type="button" className="quote-list-action" onClick={() => setPreviewId(quote.id)} aria-label={`Previsualizar presupuesto ${label}`} aria-haspopup="dialog" title="Previsualizar PDF">
                    <Eye size={17} aria-hidden="true"/>
                </button>
                <button type="button" className="quote-list-action" onClick={() => a.openQuote(quote.id)} aria-label={`Editar presupuesto ${label}`} title="Editar presupuesto">
                    <Pencil size={17} aria-hidden="true"/>
                </button>
                <QuoteDeleteButton quote={quote}/>
            </div>
        </article>
    })}
 </section>{preview && <QuotePreview key={preview.id} quote={preview} onClose={() => setPreviewId('')}/>}</div>
}
