"use server"
import { createHash } from "node:crypto"
import { getPrivateSession } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
async function authorized() {
 const session = await getPrivateSession()
 if (!session || session.role !== "Dirección") throw new Error('No tienes permiso para acceder a los documentos del cliente.')
 return createClient()
}
export async function uploadEngagementPDF(form: FormData) {
 const db = await authorized()
 const file = form.get('file')
 let engagementId = String(form.get('engagementId') || '')
 const leadId = String(form.get('leadId') || '')
 const title = String(form.get('title') || '').trim()
 const author = String(form.get('author') || '').trim()
 const date = String(form.get('date') || '')
 if (!(file instanceof File) || !file.size || file.size>10*1024*1024 || file.type!=='application/pdf') throw new Error('Adjunta un PDF de hasta 10 MB.')
 if (!title || title.length>150 || !author || author.length>150 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Revisa el título, el autor y la fecha.')
 const bytes = new Uint8Array(await file.arrayBuffer())
 if (new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-') throw new Error('El archivo no es un PDF válido.')
 if(leadId){
  const {data,error}=await db.rpc('workspace_client_documents',{p_lead:leadId})
  if(error?.code==='PGRST202')throw new Error('Aplica la migración 202611240016_client_workspace.sql en Supabase.')
  if(error||!data)throw new Error('No se ha encontrado el cliente para adjuntar el PDF.')
  engagementId=data
 }
 const { data: engagement, error: missing } = await db.from('engagements').select('id').eq('id',engagementId).single()
 if (missing || !engagement) throw new Error('No se ha encontrado el encargo.')
 const digest = createHash("sha256").update(bytes).digest("hex")
 const path = `${engagementId}/${digest}.pdf`
 const {data:existing,error:duplicateCheck} = await db.from('engagement_files').select('id').eq('object_path',path).maybeSingle()
 if(duplicateCheck)throw new Error('No se ha podido comprobar si el documento ya existe. Inténtalo de nuevo.')
 if(existing)throw new Error('Este PDF ya está adjunto a este encargo. No se ha guardado otra copia.')
 const { error } = await db.storage.from('engagement-documents').upload(path,bytes,{ contentType:'application/pdf', upsert:false })
 if (error) throw new Error(error.message.toLowerCase().includes('already exists') ? 'Este PDF ya está adjunto a este encargo. No se ha guardado otra copia.' : 'No se ha subido el PDF. Comprueba la conexión.')
 const { error: recordError } = await db.from('engagement_files').insert({ engagement_id:engagementId,title,author,document_date:date,object_path:path,size_bytes:file.size })
 if (recordError) {
  await db.storage.from('engagement-documents').remove([path])
  throw new Error('No se ha podido guardar el documento. Vuelve a intentarlo.')
 }
 return true
}
export async function engagementPDFLink(id: string) {
 const db = await authorized()
 const { data:file,error } = await db.from('engagement_files').select('object_path,title').eq('id',id).single()
 if(error || !file) throw new Error('Documento no disponible.')
 const {data,error:linkError} = await db.storage.from('engagement-documents').createSignedUrl(file.object_path,120,{download:`${file.title.replace(/[^a-zA-Z0-9áéíóúñ ._-]/g,'')}.pdf`})
 if(linkError || !data) throw new Error('No se ha podido descargar el documento.')
 return data.signedUrl
}
