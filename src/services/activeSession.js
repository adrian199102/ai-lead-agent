// PRD-SEC-008 candidate: not imported by deployed application until migration approval.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function verifyActiveSession(db, bearer) {
  if (typeof bearer !== 'string' || !bearer.startsWith('Bearer ')) return { status: 401 }
  const token = bearer.slice(7)
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return { status: 401 }
  try {
    const { data, error } = await db.auth.getUser(token)
    if (error || !data?.user?.id) return { status: 401 }
    // Decode only the exact token already validated by Supabase Auth.
    let claims
    try { claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) }
    catch { return { status: 401 } }
    if (!claims || typeof claims.sub !== 'string' || claims.sub !== data.user.id ||
        !uuid.test(claims.sub) || typeof claims.session_id !== 'string' || !uuid.test(claims.session_id) ||
        !Number.isFinite(claims.exp) || claims.exp <= Date.now() / 1000) return { status: 401 }
    const result = await db.rpc('check_backend_active_session', { p_user_id: claims.sub, p_session_id: claims.session_id })
    if (result.error || typeof result.data !== 'boolean') return { status: 503 }
    return result.data ? { status: 200, user: data.user, sessionId: claims.session_id } : { status: 401 }
  } catch { return { status: 503 } }
}
