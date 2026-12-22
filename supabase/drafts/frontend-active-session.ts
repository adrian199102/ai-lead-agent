// Staged frontend helper; activate only after hosted session migration approval.
import type { SupabaseClient, User } from '@supabase/supabase-js'
type ActiveSessionResult = { status: 200; user: User } | { status: 401 | 503; user: null }
export async function verifyCurrentActiveSession(db: SupabaseClient): Promise<ActiveSessionResult> {
  try {
    const { data, error } = await db.auth.getUser()
    if (error || !data?.user) return { status: 401, user: null }
    const probe = await db.rpc('check_current_active_session')
    if (probe.error || typeof probe.data !== 'boolean') return { status: 503, user: null }
    if (!probe.data) return { status: 401, user: null }
    return { status: 200, user: data.user }
  } catch {
    return { status: 503, user: null }
  }
}
