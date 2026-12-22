import { verifySandboxStarterCatalog } from './paddleSandboxCatalog.js'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const transactionId = /^txn_[a-z0-9]{26}$/
export const sandboxPreview = env => env.VERCEL === '1' && env.VERCEL_ENV === 'preview' && env.PADDLE_ENVIRONMENT === 'sandbox'
const fail = () => ({status:503,error:'Checkout unavailable; contact support before retrying'})
export async function startSandboxCheckout({db, env, auth, businessId, fetchImpl=fetch}) {
  if (!sandboxPreview(env) || env.PADDLE_SANDBOX_CHECKOUT_ENABLED !== 'true') return {status:404,error:'Not found'}
  if (auth?.status !== 200 || !uuid.test(auth.user?.id ?? '') || !uuid.test(auth.sessionId ?? '') || !uuid.test(businessId ?? '')) return {status:401,error:'Unauthorized'}
  try {
    const catalog=await verifySandboxStarterCatalog({env,fetchImpl})
    // A one-shot, owner-authorized database attempt must exist before POST.
    // An ambiguous POST/bind failure is deliberately not retried.
    const {data:attempt,error}=await db.rpc('begin_sandbox_checkout',{
      p_business_id:businessId,p_user_id:auth.user.id,p_session_id:auth.sessionId,p_price_id:catalog.priceId
    })
    if(error) return fail()
    if(attempt?.status==='unauthorized') return {status:401,error:'Unauthorized'}
    if(attempt?.status==='forbidden') return {status:403,error:'Forbidden'}
    if(attempt?.status==='pending') return {status:409,error:'Checkout already initiated; contact support if unavailable'}
    if(attempt?.status!=='reserved'||!uuid.test(attempt.id??'')) return fail()
    const response=await fetchImpl('https://sandbox-api.paddle.com/transactions',{
      method:'POST',headers:{Authorization:'Bearer '+env.PADDLE_API_KEY,Accept:'application/json','Content-Type':'application/json'},
      redirect:'error',signal:AbortSignal.timeout(8000),
      body:JSON.stringify({items:[{price_id:catalog.priceId,quantity:1}],collection_mode:'automatic',custom_data:{checkout_attempt_id:attempt.id}})
    })
    if(!response.ok) return fail()
    const {data:t}=await response.json()
    if(!transactionId.test(t?.id??'')||!['draft','ready'].includes(t.status)||
        t.collection_mode!=='automatic'||t.currency_code!=='USD'||t.custom_data?.checkout_attempt_id!==attempt.id||
        t.customer_id!==null||t.subscription_id!==null||t.discount_id!==null||
        !Array.isArray(t.items)||t.items.length!==1||t.items[0]?.price?.id!==catalog.priceId||t.items[0]?.quantity!==1) return fail()
    const bound=await db.rpc('bind_sandbox_checkout',{p_attempt_id:attempt.id,p_transaction_id:t.id,p_user_id:auth.user.id,p_session_id:auth.sessionId})
    if(bound.error||bound.data!==true) return fail()
    return {status:201,transactionId:t.id}
  } catch {return fail()}
}

/** Read-only recovery of the owner's bound, unpaid transaction. Never creates or updates provider records. */
export async function resumeSandboxCheckout({db,env,auth,businessId,fetchImpl=fetch}){
 if(!sandboxPreview(env)||env.SUPABASE_URL!=='https://rrpglnllrdvculbslxnn.supabase.co'||env.PADDLE_SANDBOX_CHECKOUT_ENABLED!=='true'||!env.PADDLE_SANDBOX_QA_BUSINESS_ID||businessId!==env.PADDLE_SANDBOX_QA_BUSINESS_ID)return {status:404,error:'Not found'}
 if(auth?.status!==200||!auth.user?.email_confirmed_at||!uuid.test(auth.user?.id??'')||!uuid.test(auth.sessionId??'')||!uuid.test(businessId??''))return {status:401,error:'Unauthorized'}
 const unavailable={status:409,error:'No resumable checkout; contact support'}
 try{
  const {data:a,error}=await db.rpc('lookup_sandbox_checkout_resume',{p_business_id:businessId,p_user_id:auth.user.id,p_session_id:auth.sessionId})
  if(error)return fail()
  if(!a||!uuid.test(a.id??'')||!transactionId.test(a.transaction_id??'')||a.business_id!==businessId||a.owner_user_id!==auth.user.id||a.price_id!==env.PADDLE_STARTER_PRICE_ID)return unavailable
  const catalog=await verifySandboxStarterCatalog({env,fetchImpl})
  const res=await fetchImpl('https://sandbox-api.paddle.com/transactions/'+a.transaction_id,{method:'GET',headers:{Authorization:'Bearer '+env.PADDLE_API_KEY,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)})
  if(!res.ok)return fail()
  const {data:t}=await res.json()
  if(t?.id!==a.transaction_id||!['draft','ready'].includes(t.status)||t.collection_mode!=='automatic'||t.currency_code!=='USD'||
     t.custom_data?.checkout_attempt_id!==a.id||t.subscription_id!==null||t.discount_id!==null||
     !Array.isArray(t.payments)||t.payments.length!==0||!Array.isArray(t.items)||t.items.length!==1||
     t.items[0]?.price?.id!==catalog.priceId||t.items[0]?.quantity!==1)return unavailable
  // Recheck the session, owner and terminal-event/evidence absence after provider lookup.
  const recheck=await db.rpc('lookup_sandbox_checkout_resume',{p_business_id:businessId,p_user_id:auth.user.id,p_session_id:auth.sessionId})
  if(recheck.error)return fail()
  if(recheck.data?.id!==a.id||recheck.data?.transaction_id!==a.transaction_id||recheck.data?.business_id!==businessId||recheck.data?.owner_user_id!==auth.user.id||recheck.data?.price_id!==catalog.priceId)return unavailable
  return {status:200,transactionId:a.transaction_id}
 }catch{return fail()}
}
