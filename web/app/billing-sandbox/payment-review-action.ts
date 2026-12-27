'use server'
import { serverClient } from '@/lib/supabase/server'
import { verifyCurrentActiveSession } from '@/lib/supabase/active-session'
const DEV='https://rrpglnllrdvculbslxnn.supabase.co'
const API='https://ai-lead-agent-api-git-feature-secure-0dfa22-adriangraven02-9841.vercel.app'
type Result='recorded'|'updated'|'duplicate'|'stale'|'reviewed'|'partial'|'unverified'|'unavailable'
export async function reviewQaPayment(businessId:string,eventId:string,operation:'adjustments'|'renewal_and_adjustments'):Promise<Result>{
 if(process.env.VERCEL!=='1'||process.env.VERCEL_ENV!=='preview'||process.env.NEXT_PUBLIC_SUPABASE_URL!==DEV||
    process.env.PADDLE_SANDBOX_PAYMENT_REVIEW_ENABLED!=='true'||typeof businessId!=='string'||
    !process.env.PADDLE_SANDBOX_QA_BUSINESS_ID||businessId!==process.env.PADDLE_SANDBOX_QA_BUSINESS_ID||
    !['adjustments','renewal_and_adjustments'].includes(operation)||typeof eventId!=='string'||!/^evt_[a-z0-9]{26}$/.test(eventId))return 'unavailable'
 try{
  const db=await serverClient()
  const active=await verifyCurrentActiveSession(db)
  if(active.status!==200||!active.user.email_confirmed_at)return 'unavailable'
  const {data,error}=await db.from('business_memberships').select('role').eq('business_id',businessId).eq('user_id',active.user.id).maybeSingle()
  if(error||data?.role!=='owner')return 'unavailable'
  const {data:{session}}=await db.auth.getSession()
  const bypass=process.env.AI_LEAD_AGENT_API_BYPASS_SECRET
  if(!session?.access_token||!bypass)return 'unavailable'
  const response=await fetch(API+'/v1/billing/sandbox/payment-review',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,'x-vercel-protection-bypass':bypass},body:JSON.stringify({business_id:businessId,event_id:eventId,operation}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})
  const {result}=await response.json()
  if(!response.ok)return result==='partial'?'partial':response.status===409?'unverified':'unavailable'
  return result==='recorded'||result==='updated'||result==='duplicate'||result==='stale'||result==='reviewed'?result:'unavailable'
 }catch{return 'unavailable'}
}
