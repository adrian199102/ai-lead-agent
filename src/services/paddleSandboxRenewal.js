import { sandboxPreview } from './paddleSandboxCheckout.js'
const DEV='https://rrpglnllrdvculbslxnn.supabase.co'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const id=(value,prefix)=>typeof value==='string'&&new RegExp('^'+prefix+'_[a-z0-9]{26}$').test(value)
const utc=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value)&&Number.isFinite(Date.parse(value))
const money=value=>typeof value==='string'&&/^\d{1,9}$/.test(value)?Number(value):NaN
const fail=()=>({status:'unverified'})
const allowed=(env,link,nowMs)=>env&&sandboxPreview(env)&&env.SUPABASE_URL===DEV&&uuid.test(env.PADDLE_SANDBOX_QA_BUSINESS_ID??'')&&
 typeof env.PADDLE_API_KEY==='string'&&env.PADDLE_API_KEY.startsWith('pdl_sdbx_apikey_')&&Number.isFinite(nowMs)&&
 link&&link.business_id===env.PADDLE_SANDBOX_QA_BUSINESS_ID&&id(link.event_id,'evt')&&id(link.transaction_id,'txn')&&
 id(link.subscription_id,'sub')&&id(link.customer_id,'ctm')&&id(link.price_id,'pri')&&link.price_id===env.PADDLE_STARTER_PRICE_ID
async function get(path,env,fetchImpl){
 const res=await fetchImpl('https://sandbox-api.paddle.com'+path,{method:'GET',headers:{Authorization:'Bearer '+env.PADDLE_API_KEY,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)})
 if(!res.ok)throw Error('unavailable')
 return res.json()
}
/** Trusted private event/evidence linkage only. No provider writes or access. */
export async function verifySandboxRenewal({env,link,fetchImpl=fetch,nowMs=Date.now()}={}){
 if(!allowed(env,link,nowMs)||!uuid.test(link.attempt_id??''))return fail()
 try{
  const {data:t}=await get('/transactions/'+link.transaction_id,env,fetchImpl)
  if(t?.id!==link.transaction_id||t.origin!=='subscription_recurring'||t.status!=='completed'||t.collection_mode!=='automatic'||
   t.subscription_id!==link.subscription_id||t.customer_id!==link.customer_id||t.currency_code!=='USD'||t.discount_id!==null||
   (t.custom_data!==null&&(!t.custom_data||t.custom_data.checkout_attempt_id!==link.attempt_id))||!Array.isArray(t.items)||t.items.length!==1)return fail()
  const i=t.items[0],p=t.billing_period
  if(i?.quantity!==1||i.price?.id!==link.price_id||i.price?.unit_price?.currency_code!=='USD'||i.price?.unit_price?.amount!=='2900'||
   i.price?.billing_cycle?.interval!=='month'||i.price?.billing_cycle?.frequency!==1||i.price?.trial_period!==null||i.proration!==null||
   !p||!utc(p.starts_at)||!utc(p.ends_at)||Date.parse(p.starts_at)>nowMs+300000||Date.parse(p.ends_at)<=Date.parse(p.starts_at)||
   Date.parse(p.ends_at)-Date.parse(p.starts_at)>32*86400000)return fail()
  const totals=t.details?.totals
  const subtotal=money(totals?.subtotal),tax=money(totals?.tax),total=money(totals?.total),grand=money(totals?.grand_total)
  if(totals?.currency_code!=='USD'||totals?.discount!=='0'||totals?.credit!=='0'||totals?.credit_to_balance!=='0'||totals?.balance!=='0'||
   subtotal+tax!==total||total!==grand||(subtotal!==2900&&total!==2900)||grand<2900)return fail()
  const captured=Array.isArray(t.payments)?t.payments.filter(x=>x?.status==='captured'):[]
  if(captured.length!==1||money(captured[0]?.amount)!==grand||captured[0]?.error_code!==null||!uuid.test(captured[0]?.payment_attempt_id??''))return fail()
  return {status:'verified_candidate',eventId:link.event_id,businessId:link.business_id,transactionId:link.transaction_id,subscriptionId:link.subscription_id,
   customerId:link.customer_id,priceId:link.price_id,amountMinor:grand,currency:'USD',periodStartsAt:p.starts_at,periodEndsAt:p.ends_at}
 }catch{return fail()}
}
/** Review the entire transaction adjustment list. More than fifty records,
 * malformed pagination, or unsupported records fail closed; no amount netting
 * or automatic release of refund/chargeback/reversal holds. */
export async function verifySandboxAdjustmentReview({env,link,fetchImpl=fetch,nowMs=Date.now()}={}){
 if(!allowed(env,link,nowMs))return fail()
 try{
  const {data,meta}=await get('/adjustments?transaction_id='+link.transaction_id+'&per_page=50',env,fetchImpl)
  if(!Array.isArray(data)||data.length>50||meta?.pagination?.has_more!==false)return fail()
  const ids=new Set(),adjustments=[]
  for(const a of data){
   if(!id(a?.id,'adj')||ids.has(a.id)||a.transaction_id!==link.transaction_id||a.subscription_id!==link.subscription_id||
    a.customer_id!==link.customer_id||a.currency_code!=='USD'||!['refund','credit','chargeback','chargeback_reverse','chargeback_warning','chargeback_warning_reverse','credit_reverse'].includes(a.action)||
    !['pending_approval','approved','rejected','reversed'].includes(a.status)||!['full','partial'].includes(a.type))return fail()
   ids.add(a.id);adjustments.push({id:a.id,action:a.action,status:a.status,type:a.type})
  }
  adjustments.sort((a,b)=>a.id.localeCompare(b.id))
  return {status:'verified_candidate',eventId:link.event_id,businessId:link.business_id,transactionId:link.transaction_id,
   subscriptionId:link.subscription_id,customerId:link.customer_id,checkedAt:new Date(nowMs).toISOString(),adjustments}
 }catch{return fail()}
}
