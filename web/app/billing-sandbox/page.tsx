import Link from 'next/link'
import SandboxPortal from './sandbox-portal'
import { sandboxPortalEnabled } from '@/lib/sandbox-portal'
import SandboxBillingStatus from './sandbox-billing-status'
import SandboxCheckout from './sandbox-checkout'
import SandboxReconciliation from './sandbox-reconciliation'
import SandboxSubscription from './sandbox-subscription'
import SandboxPaymentReview from './sandbox-payment-review'
import { redirect, notFound } from 'next/navigation'
import { serverClient } from '@/lib/supabase/server'
import { verifyCurrentActiveSession } from '@/lib/supabase/active-session'
export const dynamic='force-dynamic'
export const maxDuration=30
const DEV='https://rrpglnllrdvculbslxnn.supabase.co'
const API='https://ai-lead-agent-api-git-feature-secure-0dfa22-adriangraven02-9841.vercel.app'
export default async function BillingSandbox({searchParams}:{searchParams:Promise<{business?:string;verify?:string;_ptxn?:string}>}){
 if(process.env.VERCEL!=='1'||process.env.VERCEL_ENV!=='preview'||process.env.NEXT_PUBLIC_SUPABASE_URL!==DEV)notFound()
 const db=await serverClient()
 const active=await verifyCurrentActiveSession(db)
 if(active.status===401)redirect('/login')
 if(active.status!==200||!active.user?.email_confirmed_at)return <main className="mx-auto max-w-2xl p-8">Authentication unavailable or email not verified.</main>
 const {data,error}=await db.from('business_memberships').select('business_id,businesses(name)').eq('user_id',active.user.id).eq('role','owner')
 if(error)return <main className="mx-auto max-w-2xl p-8">Workspace check unavailable.</main>
 const workspaces=(data||[]).map(m=>({id:m.business_id,name:(m.businesses as unknown as {name:string}|null)?.name||'Workspace'}))
 const params=await searchParams
 if(params._ptxn!==undefined)notFound()
 const selected=params.business?workspaces.find(w=>w.id===params.business):workspaces[0]
 const statusEnabled=!!selected&&process.env.BILLING_SANDBOX_STATUS_ENABLED==='true'&&
  (selected.id===process.env.PADDLE_SANDBOX_QA_BUSINESS_ID||selected.id===process.env.BILLING_TRIAL_ADMISSION_QA_BUSINESS_ID)
 let billingStatus:unknown=null
 if(statusEnabled&&selected){
  try {
   const {data,error}=await db.rpc('inspect_workspace_billing_status',{p_business_id:selected.id})
   if(!error)billingStatus=data
  }catch{/* Do not expose internal data or errors. */}
 }
 let result='not_requested'
 if(selected&&params.verify==='1'){
  result='unavailable'
  const {data:{session}}=await db.auth.getSession()
  const bypass=process.env.AI_LEAD_AGENT_API_BYPASS_SECRET
  if(session?.access_token&&bypass){
   try{
    const res=await fetch(API+'/v1/billing/sandbox/catalog',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,'x-vercel-protection-bypass':bypass},body:JSON.stringify({business_id:selected.id}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)})
    if(res.ok){
     const {catalog}=await res.json()
     if(catalog?.currency==='USD'&&catalog?.amountMinor===2900&&catalog?.interval==='month'&&/^pri_[a-z0-9]{26}$/.test(catalog?.priceId||'')&&/^pro_[a-z0-9]{26}$/.test(catalog?.productId||''))result='verified'
    }
   }catch{/* Do not expose provider, token, or transport details. */}
  }
 }
 return <main className="min-h-screen bg-slate-50 p-6 md:p-12"><div className="mx-auto max-w-2xl rounded-2xl border bg-white p-8 shadow-sm"><Link href="/dashboard" className="text-sm font-medium text-indigo-600">Back to dashboard</Link><h1 className="mt-5 text-2xl font-bold">Sandbox billing verification</h1><p className="mt-2 text-sm text-slate-600">Development only. Check the Starter catalog without creating a checkout or payment.</p>
 {!selected?<p className="mt-6 text-slate-600">No authorized owner workspace selected.</p>:<><div className="mt-6 flex flex-wrap gap-2">{workspaces.map(w=><Link key={w.id} href={'/billing-sandbox?business='+w.id} className={'rounded-xl border px-4 py-2 text-sm '+(w.id===selected.id?'bg-indigo-600 text-white':'bg-white')}>{w.name}</Link>)}</div><div className="mt-6 rounded-xl border p-5"><p className="font-semibold">Starter · USD 29/month</p><p className="mt-2 text-sm text-slate-500">Workspace: {selected.name}</p><Link href={'/billing-sandbox?business='+selected.id+'&verify=1'} className="mt-4 inline-block rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white" prefetch={false}>Verify sandbox catalog</Link>
 {result==='verified'&&<p role="status" className="mt-4 rounded-lg bg-green-50 p-3 font-medium text-green-800">PASS — Starter catalog verified against Paddle Sandbox.</p>}
 {result==='unavailable'&&<p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Catalog verification unavailable or configuration mismatch. No checkout was created.</p>}
 {statusEnabled&&<SandboxBillingStatus value={billingStatus}/>}
 {sandboxPortalEnabled(process.env,selected.id)&&<SandboxPortal key={selected.id} businessId={selected.id}/>}
 {selected.id===process.env.PADDLE_SANDBOX_QA_BUSINESS_ID&&process.env.PADDLE_SANDBOX_CHECKOUT_ENABLED==='true'&&/^test_[a-z0-9]+$/i.test(process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN||'')&&<SandboxCheckout businessId={selected.id} token={process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN!}/>}
 {selected.id===process.env.PADDLE_SANDBOX_QA_BUSINESS_ID&&process.env.PADDLE_SANDBOX_RECONCILIATION_ENABLED==='true'&&<SandboxReconciliation businessId={selected.id}/>}
 {selected.id===process.env.PADDLE_SANDBOX_QA_BUSINESS_ID&&process.env.PADDLE_SANDBOX_LIFECYCLE_ENABLED==='true'&&<SandboxSubscription businessId={selected.id}/>}
 {selected.id===process.env.PADDLE_SANDBOX_QA_BUSINESS_ID&&process.env.PADDLE_SANDBOX_PAYMENT_REVIEW_ENABLED==='true'&&<SandboxPaymentReview key={selected.id} businessId={selected.id}/>}
 </div></>}
 </div></main>
}
