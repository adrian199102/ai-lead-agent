import { verifySandboxStarterCatalog } from './paddleSandboxCatalog.js'
import { sandboxPreview } from './paddleSandboxCheckout.js'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const id = (value, prefix) => typeof value === 'string' && new RegExp('^'+prefix+'_[a-z0-9]{26}$').test(value)
const money = value => typeof value === 'string' && /^\d{1,12}$/.test(value) ? Number(value) : NaN
const utc = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value) && Number.isFinite(Date.parse(value))
const fail = reason => ({ status: 'unverified', reason })
const samePeriod = (a,b) => a && b && a.starts_at === b.starts_at && a.ends_at === b.ends_at
const validPeriod = (p,now) => p && utc(p.starts_at) && utc(p.ends_at) && Date.parse(p.starts_at)<=now && now<Date.parse(p.ends_at) && Date.parse(p.ends_at)-Date.parse(p.starts_at)<=32*86400000
const oneItem = (items,catalog) => Array.isArray(items) && items.length===1 && items[0]?.quantity===1 &&
  items[0]?.price?.id===catalog.priceId && items[0]?.price?.product_id===catalog.productId &&
  items[0]?.price?.unit_price?.currency_code==='USD' && items[0]?.price?.unit_price?.amount==='2900' &&
  items[0]?.price?.billing_cycle?.interval==='month' && items[0]?.price?.billing_cycle?.frequency===1 &&
  items[0]?.price?.trial_period===null

/** Read-only initial-checkout evidence. Inputs MUST come from the private checkout
 * and platform inbox ledgers, never from a browser. Not authorization, settlement,
 * refund reconciliation or an entitlement. No database write or HTTP route. */
export async function verifySandboxInitialPayment({env,attempt,event,fetchImpl=fetch,nowMs=Date.now()}={}) {
  if(!env || !sandboxPreview(env) || !Number.isFinite(nowMs) ||
     typeof env.PADDLE_API_KEY!=='string' || !env.PADDLE_API_KEY.startsWith('pdl_sdbx_apikey_')) return fail('sandbox_unavailable')
  if(!attempt || !uuid.test(attempt.id??'') || !uuid.test(attempt.business_id??'') ||
     !id(attempt.transaction_id,'txn') || !id(attempt.price_id,'pri') ||
     attempt.price_id!==env.PADDLE_STARTER_PRICE_ID) return fail('checkout_unbound')
  if(!event || !id(event.event_id,'evt') || event.event_type!=='transaction.completed' ||
     event.object_id!==attempt.transaction_id) return fail('platform_event_required')
  async function get(path) {
    const response=await fetchImpl('https://sandbox-api.paddle.com'+path,{
      method:'GET',headers:{Authorization:'Bearer '+env.PADDLE_API_KEY,Accept:'application/json'},
      redirect:'error',signal:AbortSignal.timeout(8000)
    })
    if(!response.ok) throw Error('unavailable')
    return (await response.json()).data
  }
  try {
    const catalog=await verifySandboxStarterCatalog({env,fetchImpl})
    const t=await get('/transactions/'+attempt.transaction_id)
    if(t?.id!==attempt.transaction_id || t.status!=='completed' || t.collection_mode!=='automatic' ||
       t.custom_data?.checkout_attempt_id!==attempt.id || t.currency_code!=='USD' ||
       t.discount_id!==null || !id(t.customer_id,'ctm') || !id(t.subscription_id,'sub') ||
       !oneItem(t.items,catalog) || t.items[0].proration!==null ||
       !validPeriod(t.billing_period,nowMs)) return fail('transaction_mismatch')
    const totals=t.details?.totals
    const subtotal=money(totals?.subtotal),tax=money(totals?.tax),total=money(totals?.total),grand=money(totals?.grand_total)
    // Allow tax-inclusive or tax-exclusive USD base pricing only.
    if(totals?.currency_code!=='USD' || totals?.discount!=='0' || totals?.credit!=='0' ||
       totals?.credit_to_balance!=='0' || totals?.balance!=='0' || subtotal+tax!==total ||
       total!==grand || grand<=0 || (subtotal!==2900 && total!==2900)) return fail('amount_mismatch')
    const captured=Array.isArray(t.payments)?t.payments.filter(p=>p?.status==='captured'):[]
    // Initial Starter checkout does not support installments, credits or split tender.
    if(captured.length!==1 || money(captured[0]?.amount)!==grand || captured[0]?.error_code!==null ||
       !uuid.test(captured[0]?.payment_attempt_id??'')) return fail('payment_unconfirmed')
    const s=await get('/subscriptions/'+t.subscription_id)
    if(s?.id!==t.subscription_id || s.customer_id!==t.customer_id || s.status!=='active' ||
       s.currency_code!=='USD' || s.collection_mode!=='automatic' ||
       s.billing_cycle?.interval!=='month' || s.billing_cycle?.frequency!==1 ||
       s.custom_data?.checkout_attempt_id!==attempt.id || !oneItem(s.items,catalog) ||
       s.items[0]?.status!=='active' || !samePeriod(s.current_billing_period,t.billing_period) ||
       !validPeriod(s.current_billing_period,nowMs)) return fail('subscription_mismatch')
    // Do not return any customer contact or payment method details.
    return {status:'verified_candidate',transactionId:t.id,subscriptionId:s.id,customerId:t.customer_id,
      businessId:attempt.business_id,attemptId:attempt.id,priceId:catalog.priceId,eventId:event.event_id,
      amountMinor:grand,currency:'USD',periodStartsAt:t.billing_period.starts_at,periodEndsAt:t.billing_period.ends_at}
  } catch { return fail('provider_unavailable') }
}
