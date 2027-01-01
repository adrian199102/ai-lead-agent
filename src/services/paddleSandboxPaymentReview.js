import { sandboxPreview } from './paddleSandboxCheckout.js'
import { verifySandboxRenewal,verifySandboxAdjustmentReview } from './paddleSandboxRenewal.js'
const DEV='https://rrpglnllrdvculbslxnn.supabase.co'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const eventPattern=/^evt_[a-z0-9]{26}$/
export const paymentReviewEnabled=env=>env&&sandboxPreview(env)&&env.SUPABASE_URL===DEV&&env.PADDLE_SANDBOX_PAYMENT_REVIEW_ENABLED==='true'&&uuid.test(env.PADDLE_SANDBOX_QA_BUSINESS_ID??'')
const respond=(status,result)=>({status,result})
/** Trusted future QA owner entry point; no public route or automatic worker.
 * Must be called only after owner authorization and with a fresh recheck. */
export async function reviewSandboxPayment({db,env,businessId,eventId,operation,reauthorize,fetchImpl=fetch,nowMs=Date.now()}){
 if(!paymentReviewEnabled(env)||businessId!==env.PADDLE_SANDBOX_QA_BUSINESS_ID)return respond(404,'unavailable')
 if(!eventPattern.test(eventId??'')||!['renewal','adjustments'].includes(operation)||typeof reauthorize!=='function')return respond(400,'invalid')
 const renewal=operation==='renewal'
 try{
  const found=await db.rpc(renewal?'lookup_sandbox_renewal_event':'lookup_sandbox_adjustment_review',{p_event_id:eventId,p_business_id:businessId})
  if(found.error)return respond(503,'unavailable')
  const link=found.data
  if(!link||link.event_id!==eventId||link.business_id!==businessId)return respond(404,'not_found')
  const receipt=await (renewal?verifySandboxRenewal:verifySandboxAdjustmentReview)({env,link,fetchImpl,nowMs})
  if(receipt.status!=='verified_candidate')return respond(409,'unverified')
  if(!await reauthorize())return respond(403,'unavailable')
  const common={p_event_id:eventId,p_business_id:businessId,p_transaction_id:receipt.transactionId,p_subscription_id:receipt.subscriptionId,p_customer_id:receipt.customerId}
  const saved=await (renewal?db.rpc('record_sandbox_renewal_evidence',{...common,p_price_id:receipt.priceId,p_amount_minor:receipt.amountMinor,p_currency:receipt.currency,
   p_period_starts_at:receipt.periodStartsAt,p_period_ends_at:receipt.periodEndsAt}):db.rpc('record_sandbox_adjustment_review',{...common,p_checked_at:receipt.checkedAt,p_adjustments:receipt.adjustments}))
  if(saved.error)return respond(503,'unavailable')
  if(['recorded','updated','duplicate','stale'].includes(saved.data))return respond(200,saved.data)
  if(['gap','conflict','invalid','unlinked'].includes(saved.data))return respond(409,'unverified')
  return respond(503,'unavailable')
 }catch{return respond(503,'unavailable')}
}

/** At most two sequential read-only provider reviews of one ordinary event.
 * Partial success is explicit; no automatic retry, entitlement or payment. */
export async function reviewSandboxPaymentBatch(args,review=reviewSandboxPayment){
 if(!paymentReviewEnabled(args.env)||args.businessId!==args.env.PADDLE_SANDBOX_QA_BUSINESS_ID)return respond(404,'unavailable')
 if(!eventPattern.test(args.eventId??'')||!['adjustments','renewal_and_adjustments'].includes(args.operation)||typeof args.reauthorize!=='function')return respond(400,'invalid')
 if(args.operation==='adjustments')return review({...args,operation:'adjustments'})
 const renewal=await review({...args,operation:'renewal'})
 if(renewal.status!==200)return renewal
 // A successful renewal evidence record is durable even if adjustment review
 // cannot finish. Never represent partial progress as successful coverage.
 const adjustments=await review({...args,operation:'adjustments'})
 if(adjustments.status!==200)return respond(adjustments.status,'partial')
 return respond(200,'reviewed')
}
