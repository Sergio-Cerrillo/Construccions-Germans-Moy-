import { getPrivateSession } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getPrivateSession()
  if (session?.role !== "Dirección") return new Response(null, { status: 403 })

  const { id } = await params
  const db = await createClient()
  const { data: expense } = await db.from("expenses").select("document_path,document_type").eq("id", id).maybeSingle()
  if (!expense?.document_path || !expense.document_type) return new Response("Documento no disponible", { status: 404 })

  const { data: file, error } = await db.storage.from("expense-documents").download(expense.document_path)
  if (error || !file) return new Response("Documento no disponible", { status: 404 })

  return new Response(file.stream(), {
    headers: {
      "Content-Type": expense.document_type,
      "Content-Disposition": "inline",
      "Content-Length": String(file.size),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'self'",
    },
  })
}
