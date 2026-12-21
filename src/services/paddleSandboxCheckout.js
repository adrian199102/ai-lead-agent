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
