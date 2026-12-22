import { sandboxPreview } from './paddleSandboxCheckout.js'
import { verifySandboxSubscriptionObservation } from './paddleSandboxSubscription.js'
const DEV='https://rrpglnllrdvculbslxnn.supabase.co'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const eventPattern=/^evt_[a-z0-9]{26}$/
export const lifecycleEnabled=env=>sandboxPreview(env)&&env.SUPABASE_URL===DEV&&env.PADDLE_SANDBOX_LIFECYCLE_ENABLED==='true'&&uuid.test(env.PADDLE_SANDBOX_QA_BUSINESS_ID??'')
const respond=(status,result)=>({status,result})
/** QA owner authentication MUST precede invocation; recheck it after provider
 * I/O. Only the observation RPC can write; no payment or entitlement changes. */
export async function observeSandboxSubscription({db,env,businessId,eventId,reauthorize,fetchImpl=fetch,nowMs=Date.now()}){
 if(!lifecycleEnabled(env)||businessId!==env.PADDLE_SANDBOX_QA_BUSINESS_ID)return respond(404,'unavailable')
 if(!eventPattern.test(eventId??'')||typeof reauthorize!=='function')return respond(400,'invalid')
 try{
  const found=await db.rpc('lookup_sandbox_subscription_observation',{p_event_id:eventId})
  if(found.error)return respond(503,'unavailable')
  const link=found.data
  if(!link||link.event_id!==eventId||link.business_id!==businessId)return respond(404,'not_found')
  const observation=await verifySandboxSubscriptionObservation({env,link,fetchImpl,nowMs})
  if(observation.status!=='verified_candidate')return respond(409,'unverified')
  if(!await reauthorize())return respond(403,'unavailable')
  const saved=await db.rpc('record_sandbox_subscription_observation',{
   p_event_id:eventId,p_business_id:businessId,p_subscription_id:observation.subscriptionId,
   p_customer_id:observation.customerId,p_price_id:observation.priceId,p_status:observation.providerStatus,
   p_provider_updated_at:observation.providerUpdatedAt,p_period_starts_at:observation.periodStartsAt,p_period_ends_at:observation.periodEndsAt,
   p_scheduled_action:observation.scheduledAction,p_scheduled_effective_at:observation.scheduledEffectiveAt
  })
  if(saved.error)return respond(503,'unavailable')
  if(['recorded','updated','duplicate','stale'].includes(saved.data))return respond(200,saved.data)
  if(['conflict','invalid','unlinked'].includes(saved.data))return respond(409,'unverified')
  return respond(503,'unavailable')
 }catch{return respond(503,'unavailable')}
}
