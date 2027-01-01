'use server'
import { serverClient } from '@/lib/supabase/server'
import { verifyCurrentActiveSession } from '@/lib/supabase/active-session'
const DEV='https://rrpglnllrdvculbslxnn.supabase.co'
const API='https://ai-lead-agent-api-git-feature-secure-0dfa22-adriangraven02-9841.vercel.app'
type Result={status:'created'|'resumed';transactionId:string}|{status:'unavailable'|'already_started'}
async function checkout(businessId:string,resume:boolean):Promise<Result>{
 const unavailable={status:'unavailable'} as const
 if(process.env.VERCEL!=='1'||process.env.VERCEL_ENV!=='preview'||process.env.NEXT_PUBLIC_SUPABASE_URL!==DEV||
    process.env.PADDLE_SANDBOX_CHECKOUT_ENABLED!=='true'||typeof businessId!=='string'||!process.env.PADDLE_SANDBOX_QA_BUSINESS_ID||
    businessId!==process.env.PADDLE_SANDBOX_QA_BUSINESS_ID||!/^test_[a-z0-9]+$/i.test(process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN||''))return unavailable
 try{
  const db=await serverClient()
  const active=await verifyCurrentActiveSession(db)
  if(active.status!==200||!active.user.email_confirmed_at)return unavailable
  const {data,error}=await db.from('business_memberships').select('role').eq('business_id',businessId).eq('user_id',active.user.id).maybeSingle()
  if(error||data?.role!=='owner')return unavailable
  const {data:{session}}=await db.auth.getSession()
  const bypass=process.env.AI_LEAD_AGENT_API_BYPASS_SECRET
  if(!session?.access_token||!bypass)return unavailable
  const res=await fetch(API+'/v1/billing/sandbox/checkout'+(resume?'/resume':''),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,'x-vercel-protection-bypass':bypass},body:JSON.stringify({business_id:businessId}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})
  if(res.status===409)return resume?unavailable:{status:'already_started'}
  if(res.status!==(resume?200:201))return unavailable
  const {transaction_id}=await res.json()
  if(typeof transaction_id!=='string'||!/^txn_[a-z0-9]{26}$/.test(transaction_id))return unavailable
  return {status:resume?'resumed':'created',transactionId:transaction_id}
 }catch{return unavailable}
}

export async function beginQaCheckout(businessId:string):Promise<Result>{return checkout(businessId,false)}
export async function resumeQaCheckout(businessId:string):Promise<Result>{return checkout(businessId,true)}
