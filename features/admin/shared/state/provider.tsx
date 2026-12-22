"use client"
import { Toaster, toast } from '@/components/ui/toast'
import { loadCRM, saveCRM } from '@/features/admin/crm/actions'
import { emptyState } from './empty-state'
import { DEMO_KEY, isDemoState, transact, type Command, type DemoState, type Role, type Module } from './model'
import { CRM_RESOURCES, CRM_CACHE_TTL, RESOURCE_KEYS, resourcesForCommand, resourcesForModule, resourcesForLocation, staleResources, type CRMResource } from './crm-resources'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

type DemoContext = {
 state:DemoState;role:Role|null;ready:boolean;error:string
 dispatch:(command:Command)=>boolean|Promise<boolean>
 refreshCRM:(resources?:CRMResource[],announceMutation?:boolean)=>Promise<void>
 ensureModule:(module:Module)=>Promise<void>
 refreshing:boolean;updatesAvailable:boolean
 owners:{id:string;name:string}[];reset:()=>void
}
const Context=createContext<DemoContext|null>(null)
export function DemoProvider({children,authorizedRole=null}:{children:React.ReactNode;authorizedRole?:Role|null}) {
 const [state,setState]=useState(emptyState),current=useRef(state)
 const parent=useContext(Context)
 const setError=useCallback((message:string)=>{
   setErrorState(message)
   if(message) toast.error(message,{priority:'high'})
 },[])
 const [ready,setReady]=useState(false),[error,setErrorState]=useState('')
 const [owners,setOwners]=useState<{id:string;name:string}[]>([])
 const [refreshing,setRefreshing]=useState(false),[updatesAvailable,setUpdatesAvailable]=useState(false)
 const loadedAt=useRef<Partial<Record<CRMResource,number>>>({})
 const activeResources=useRef<CRMResource[]>([...CRM_RESOURCES])
 const queue=useRef<Promise<void>>(Promise.resolve())
 const channel=useRef<BroadcastChannel|null>(null)
 const role=authorizedRole
 const loadResources=useCallback((resources:CRMResource[],force=false)=>{
  const task=queue.current.catch(()=>{}).then(async()=>{
   const wanted=staleResources(resources,loadedAt.current,Date.now(),force)
   if(!wanted.length)return
   setRefreshing(true)
   try {
    const data=await loadCRM(wanted)
    const next={...current.current}
    for(const resource of wanted) {
     for(const key of RESOURCE_KEYS[resource]) {
      if(key==='owners')setOwners(data.owners)
      else Object.assign(next,{[key]:data[key]})
     }
     loadedAt.current[resource]=Date.now()
    }
    current.current=next;setState(next);setError('');setUpdatesAvailable(false)
   } finally {setRefreshing(false)}
  })
  queue.current=task
  return task
 },[])
 const refreshCRM=useCallback(async(resources?:CRMResource[],announceMutation=false)=>{
  if(announceMutation)channel.current?.postMessage({type:'invalidate'})
  try{await loadResources(resources??activeResources.current,true)}catch(e){setError(e instanceof Error?e.message:'No se han podido actualizar los datos.');throw e}
 },[loadResources])
 const ensureModule=useCallback(async(module:Module)=>{
  if(!role)return
  const resources=role==='Operario' ? (module==='Obras'||module==='Inicio')?['jobs','events'] as const:module==='Agenda'?['events'] as const:[] : resourcesForModule(module);activeResources.current=[...resources]
  try{await loadResources([...resources])}catch(e){setError(e instanceof Error?e.message:'No se han podido cargar los datos.')}
 },[role,loadResources])
 useEffect(()=>{
  let active=true
  if(role==='Dirección'){
   const initial = resourcesForLocation(new URLSearchParams(window.location.search).get('modulo'))
   activeResources.current=initial
   void loadResources(initial).catch(e=>{if(active)setError(e instanceof Error?e.message:'No se han podido cargar los datos.')}).finally(()=>{if(active)setReady(true)})
  }else setReady(true)
  return()=>{active=false}
 },[role,loadResources])
 // Cross-tab messages contain no records: they only mark the memory cache stale.
 useEffect(()=>{
  if(!role||typeof BroadcastChannel==='undefined')return
  const c=new BroadcastChannel('moya-crm-changes');channel.current=c
  c.onmessage=event=>{if(event.data?.type==='invalidate'){loadedAt.current={};setUpdatesAvailable(true)}}
  return()=>{c.close();channel.current=null}
 },[role])
 const dispatch=useCallback((command:Command):boolean|Promise<boolean>=>{
  if(role){
   if(!['client.update','quote.assign','event.save','event.delete','invoice.notes','invoice.issue','invoice.delete','invoice.discard','invoice.pay','lead.create','lead.update','lead.delete','quote.delete','job.create','job.link','job.delete','job.archive','job.assign','engagement.create','quote.create','quote.save','quote.accept','quote.number','job.convert','job.progress','job.entry','task.toggle','invoice.save'].includes(command.type)){
    setError('No se han guardado los cambios. Esta operación todavía no está conectada a la base de datos.');return false
   }
   return(async()=>{
    try{
     const result = await saveCRM(command)
     if (typeof result === "object") throw new Error(result.error)
     channel.current?.postMessage({type:'invalidate'})
     const resources=resourcesForCommand(command)
     for(const resource of resources)delete loadedAt.current[resource]
     try{await loadResources(resources,true)}catch{
      setError('Los cambios se han guardado, pero no se ha podido actualizar la lista. Recarga la página para consultar los datos actuales.');return true
     }
     toast.success(command.type==='invoice.delete'?'Factura eliminada':command.type==='quote.delete'?'Presupuesto eliminado':command.type==='lead.delete'?'Cliente eliminado':command.type==='invoice.save'?'Factura guardada':command.type==='job.convert'?'Obra creada en planificación':'Cambios guardados')
     return true
    }catch(e){if(command.type==='invoice.delete'||command.type==='quote.delete'||command.type==='lead.delete')throw e;setError(e instanceof Error?e.message:'No se han podido guardar los cambios.');return false}
   })()
  }
  try{
   const raw=localStorage.getItem(DEMO_KEY),saved=raw?JSON.parse(raw):current.current
   const next=transact(isDemoState(saved)?saved:current.current,command,role)
   localStorage.setItem(DEMO_KEY,JSON.stringify(next));current.current=next;setState(next);toast.success(next.activity[0].text);setError('');return true
  }catch(e){setError(e instanceof Error?e.message:'No se han podido guardar los cambios.');return false}
 },[role,loadResources])
 const reset=()=>{if(!role)return;loadedAt.current={};void refreshCRM().catch(()=>{})}
 return <Context.Provider value={{state,role,ready,error,dispatch,refreshCRM,ensureModule,refreshing,updatesAvailable,owners,reset}}>
  {children}
  {!parent && <Toaster className="admin-toaster" />}
 </Context.Provider>
}
export function useDemo(){const value=useContext(Context);if(!value)throw new Error('Missing DemoProvider');return value}
