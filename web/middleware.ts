import { verifyCurrentActiveSession } from '@/lib/supabase/active-session'
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request })
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return new NextResponse('Authentication unavailable', { status: 503 })
  const supabase = createServerClient(url, key, { cookies: {
    getAll() { return request.cookies.getAll() },
    setAll(items) { items.forEach(({ name, value }) => request.cookies.set(name, value)); response = NextResponse.next({ request }); items.forEach(({ name, value, options }) => response.cookies.set(name, value, options)) }
  } })
  const active = await verifyCurrentActiveSession(supabase)
  if (active.status === 503) return new NextResponse('Authentication unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } })
  const destination = request.nextUrl.pathname.startsWith('/dashboard') && active.status === 401 ? '/login'
    : request.nextUrl.pathname === '/login' && active.status === 200 ? '/dashboard' : null
  if (destination) {
    const redirect = NextResponse.redirect(new URL(destination, request.url))
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie)
    return redirect
  }
  return response
}
export const config = { runtime: 'nodejs', matcher: ['/dashboard/:path*','/login'] }
