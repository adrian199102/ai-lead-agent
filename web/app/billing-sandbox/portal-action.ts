'use server'
import { serverClient } from '@/lib/supabase/server'
import { verifyCurrentActiveSession } from '@/lib/supabase/active-session'
import { requestSandboxPortal } from '@/lib/sandbox-portal'
export async function openQaSubscriptionPortal(businessId:string):Promise<string|null>{
 return requestSandboxPortal(process.env,businessId,async id=>{
  const db=await serverClient()
  const active=await verifyCurrentActiveSession(db)
  if(active.status!==200||!active.user.email_confirmed_at)return null
  const {data,error}=await db.from('business_memberships').select('role').eq('business_id',id).eq('user_id',active.user.id).maybeSingle()
  if(error||data?.role!=='owner')return null
  const {data:{session}}=await db.auth.getSession()
  return session?.user.id===active.user.id?session.access_token:null
 })
}
