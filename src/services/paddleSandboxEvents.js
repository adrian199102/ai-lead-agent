import { verifyPaddleWebhookSignature } from './paddleWebhookSignature.js'
import { sandboxPreview } from './paddleSandboxCheckout.js'
const events=new Set(['transaction.completed','transaction.payment_failed','transaction.past_due','transaction.canceled','subscription.created','subscription.activated','subscription.updated','subscription.past_due','subscription.paused','subscription.resumed','subscription.canceled','subscription.trialing','adjustment.created','adjustment.updated'])
export async function receiveSandboxEvent({db,env,rawBody,signature,nowMs=Date.now()}) {
  // Match the exact development project gate on the other sandbox billing routes.
  if(!sandboxPreview(env)||env.SUPABASE_URL!=='https://rrpglnllrdvculbslxnn.supabase.co'||env.PADDLE_SANDBOX_WEBHOOK_ENABLED!=='true'||!env.PADDLE_SANDBOX_WEBHOOK_SECRET) return {status:404}
  if(!verifyPaddleWebhookSignature({rawBody,signature,secret:env.PADDLE_SANDBOX_WEBHOOK_SECRET,nowMs})) return {status:401}
  let event
  try {event=JSON.parse(rawBody.toString('utf8'))} catch {return {status:400}}
  if(!/^evt_[a-z0-9]{26}$/.test(event?.event_id??'')||typeof event.event_type!=='string'||
    typeof event.occurred_at!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(event.occurred_at)||
    !Number.isFinite(Date.parse(event.occurred_at))) return {status:400}
  if(!events.has(event.event_type)) return {status:200}
  const prefix=event.event_type.split('.')[0]
  const objectPattern=prefix==='transaction'?/^txn_[a-z0-9]{26}$/:prefix==='subscription'?/^sub_[a-z0-9]{26}$/:/^adj_[a-z0-9]{26}$/
  if(!objectPattern.test(event.data?.id??'')) return {status:400}
  // Persist only an event reference; authoritative provider lookup and settlement
  // are separate. Never trust browser custom_data, never store raw PII here.
  try {
    const {data,error}=await db.rpc('record_sandbox_billing_event',{p_event_id:event.event_id,p_event_type:event.event_type,p_occurred_at:event.occurred_at,p_object_id:event.data.id})
    if(error||!['recorded','duplicate'].includes(data)) return {status:503}
    return {status:200}
  } catch {return {status:503}}
}
