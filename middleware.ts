import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { getSupabaseConfig, isSupabaseConfigured } from "@/lib/supabase/config"

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request })
  if (!isSupabaseConfigured()) return response
  const { url, key } = getSupabaseConfig()
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        values.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })
  // Validates the identity with Auth; this is session refresh, not route authorization.
  await supabase.auth.getUser()
  response.headers.set("Cache-Control", "private, no-store")
  return response
}

export const config = { matcher: ["/admin/:path*", "/auth/:path*", "/login"] }
