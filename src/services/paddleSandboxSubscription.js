import { sandboxPreview } from './paddleSandboxCheckout.js'
const DEV='https://rrpglnllrdvculbslxnn.supabase.co'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const id=(value,prefix)=>typeof value==='string'&&new RegExp('^'+prefix+'_[a-z0-9]{26}$').test(value)
const utc=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value)&&Number.isFinite(Date.parse(value))
const fail=()=>({status:'unverified'})
/** Read-only provider observation. Link must come from the private lifecycle
 * lookup RPC, never client input. No route, webhook worker or entitlement. */
export async function verifySandboxSubscriptionObservation({env,link,fetchImpl=fetch,nowMs=Date.now()}={}){
 if(!env||!sandboxPreview(env)||env.SUPABASE_URL!==DEV||!uuid.test(env.PADDLE_SANDBOX_QA_BUSINESS_ID??'')||
  typeof env.PADDLE_API_KEY!=='string'||!env.PADDLE_API_KEY.startsWith('pdl_sdbx_apikey_')||!Number.isFinite(nowMs)||
  !link||link.business_id!==env.PADDLE_SANDBOX_QA_BUSINESS_ID||!uuid.test(link.attempt_id??'')||
  !id(link.event_id,'evt')||!id(link.subscription_id,'sub')||!id(link.customer_id,'ctm')||
  !id(link.price_id,'pri')||link.price_id!==env.PADDLE_STARTER_PRICE_ID)return fail()
 try{
  const response=await fetchImpl('https://sandbox-api.paddle.com/subscriptions/'+link.subscription_id,{
   method:'GET',headers:{Authorization:'Bearer '+env.PADDLE_API_KEY,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)})
  if(!response.ok)return fail()
  const {data:s}=await response.json()
  if(s?.id!==link.subscription_id||s.customer_id!==link.customer_id||s.custom_data?.checkout_attempt_id!==link.attempt_id||
   s.currency_code!=='USD'||s.collection_mode!=='automatic'||s.billing_cycle?.interval!=='month'||s.billing_cycle?.frequency!==1||
   s.discount!==null||!['active','past_due','paused','canceled','trialing'].includes(s.status)||
   !utc(s.updated_at)||Date.parse(s.updated_at)>nowMs+300000||!Array.isArray(s.items)||s.items.length!==1)return fail()
  const item=s.items[0]
  if(item?.quantity!==1||item.price?.id!==link.price_id||item.price?.unit_price?.currency_code!=='USD'||
   item.price?.unit_price?.amount!=='2900'||item.price?.billing_cycle?.interval!=='month'||item.price?.billing_cycle?.frequency!==1||
   item.price?.trial_period!==null)return fail()
  const p=s.current_billing_period
  if(p!==null&&(!p||!utc(p.starts_at)||!utc(p.ends_at)||Date.parse(p.ends_at)<=Date.parse(p.starts_at)||
   Date.parse(p.ends_at)-Date.parse(p.starts_at)>32*86400000))return fail()
  if(s.status==='active'&&p===null)return fail()
  const schedule=s.scheduled_change
  if(schedule!==null&&(!schedule||!['cancel','pause','resume'].includes(schedule.action)||!utc(schedule.effective_at)))return fail()
  return {status:'verified_candidate',eventId:link.event_id,businessId:link.business_id,subscriptionId:link.subscription_id,
   customerId:link.customer_id,priceId:link.price_id,providerStatus:s.status,providerUpdatedAt:s.updated_at,
   periodStartsAt:p?.starts_at??null,periodEndsAt:p?.ends_at??null,scheduledAction:schedule?.action??null,scheduledEffectiveAt:schedule?.effective_at??null}
 }catch{return fail()}
}
