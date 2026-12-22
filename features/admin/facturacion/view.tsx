"use client"
import { collectionTotals,isPendingInvoice } from './payment-status'
import { useEffect,useState } from 'react'
import { Plus } from 'lucide-react'
import { useActions } from '../shared/hooks/use-actions'
import { euro,invoiceBalance,invoiceTotal } from '../shared/state/model'
import { InvoiceList } from './invoice-list'
import { Stat } from '../shared/ui/stat'
export function InvoicesView({incoming=false}:{incoming?:boolean}) {
 const a=useActions(),[search,setSearch]=useState(''),[filter,setFilter]=useState('Todas')
 useEffect(()=>{setFilter(a.statusFilter==='Pendiente'?'Pendientes':'Todas')},[a.statusFilter,a.jobFilter])
 const invoices=a.state.invoices.filter(i=>(incoming?i.type==='Recibida':i.type!=='Recibida')&&(!a.jobFilter||i.jobId===a.jobFilter))
 const collections=collectionTotals(invoices)
 const confirmed=invoices.filter(i=>i.status!=='void')
 const rows=invoices.filter(i=>`${i.code} ${i.description} ${i.supplierName||''} ${a.state.leads.find(l=>l.id===i.leadId)?.name||''}`.toLowerCase().includes(search.toLowerCase())&&(filter==='Todas'||filter==='Saldadas'&&i.status!=='void'&&invoiceBalance(i)<=0||filter==='Pendientes'&&isPendingInvoice(i)))
 return <>
 <div className="a-toolbar"><div className="a-segmented">{['Todas','Pendientes','Saldadas'].map(f=><button key={f} aria-pressed={filter===f} className={filter===f?'active':''} onClick={()=>setFilter(f)}>{f}</button>)}</div>{!incoming&&<button className="a-button" onClick={()=>a.openInvoice(undefined,undefined,{kind:'outgoing'})}><Plus size={18}/>Nueva factura</button>}</div>
 <div className={`a-stats workspace-stats ${incoming?'':'invoice-stats-two'}`}><Stat title={incoming?'Facturas recibidas anteriores':'Cobrado'} value={euro(incoming?confirmed.reduce((n,i)=>n+invoiceTotal(i),0):collections.collected)} detail={incoming?"Importes con impuestos":"Importes ya cobrados, incluidos cobros parciales"}/>{incoming&&<Stat title="Pagado" value={euro(confirmed.reduce((n,i)=>n+i.paid,0))} detail="Movimientos registrados"/>}<Stat title={incoming?'Pendiente de pago':'Pendiente de cobro'} value={euro(incoming?confirmed.reduce((n,i)=>n+invoiceBalance(i),0):collections.pending)} detail="Saldo restante de las facturas"/></div>
 <section className="client-section"><header><h2>{incoming?'Historial de facturas recibidas':'Facturas emitidas'}</h2><input className="workspace-search" type="search" placeholder={incoming?'Buscar proveedor o factura':'Buscar cliente o factura'} aria-label="Buscar factura" value={search} onChange={e=>setSearch(e.target.value)}/></header><InvoiceList invoices={rows}/></section>
 </>
}
