import { sandboxPreview } from './paddleSandboxCheckout.js'
import { verifySandboxInitialPayment } from './paddleSandboxReconciliation.js'

const eventPattern=/^evt_[a-z0-9]{26}$/
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const devUrl='https://rrpglnllrdvculbslxnn.supabase.co'
export const reconciliationEnabled=env=>sandboxPreview(env)&&env.SUPABASE_URL===devUrl&&env.PADDLE_SANDBOX_RECONCILIATION_ENABLED==='true'
const respond=(status,result)=>({status,result})

/** Owner authorization MUST precede this call. An event ID is only a reference;
 * all authoritative linkage comes from the private inbox and checkout reservation.
 * Records immutable evidence, never an entitlement. */
export async function reconcileSandboxInitialPayment({db,env,businessId,eventId,fetchImpl=fetch,nowMs=Date.now()}){
 if(!reconciliationEnabled(env))return respond(404,'unavailable')
 if(!uuid.test(businessId??'')||!eventPattern.test(eventId??''))return respond(400,'invalid')
 try{
  const found=await db.rpc('lookup_sandbox_initial_payment',{p_event_id:eventId})
  if(found.error)return respond(503,'unavailable')
  const linked=found.data
  if(!linked||linked.attempt?.business_id!==businessId||linked.event?.event_id!==eventId||
    linked.event?.event_type!=='transaction.completed'||linked.event?.object_id!==linked.attempt?.transaction_id)
    return respond(404,'not_found')
  const receipt=await verifySandboxInitialPayment({env,attempt:linked.attempt,event:linked.event,fetchImpl,nowMs})
  if(receipt.status!=='verified_candidate')return respond(409,'unverified')
  const saved=await db.rpc('record_sandbox_initial_payment_evidence',{
   p_event_id:eventId,p_attempt_id:receipt.attemptId,p_subscription_id:receipt.subscriptionId,
   p_customer_id:receipt.customerId,p_price_id:receipt.priceId,p_amount_minor:receipt.amountMinor,
   p_currency:receipt.currency,p_period_starts_at:receipt.periodStartsAt,p_period_ends_at:receipt.periodEndsAt
  })
  if(saved.error)return respond(503,'unavailable')
  if(saved.data==='recorded'||saved.data==='duplicate')return respond(200,saved.data)
  if(['conflict','invalid','unlinked'].includes(saved.data))return respond(409,'unverified')
  return respond(503,'unavailable')
 }catch{return respond(503,'unavailable')}
}
