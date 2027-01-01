import { reportedUsageTokens, verifyReceipt } from './trialUsageReceipt.js'
import { SALES_MODEL } from './salesModel.js'
// Create a fresh store for each request; never share it across requests.
export function createConversationStore(db,{model=SALES_MODEL,clock=Date.now,guardrailsEnabled=false,salesDecisionsEnabled=false,trialScope=null}={}) {
 if(trialScope!==null&&!guardrailsEnabled) throw new Error('Trial admission requires ICE guardrails')
 const pending=new Map()
 async function rpc(name,args){
  const {data,error}=await db.rpc(name,args)
  if(error) throw Object.assign(new Error(error.message),{code:error.code})
  return data
 }
 return {
 async reserve({widgetId,tokenHash,eventKey,message}){
  const result=await rpc(guardrailsEnabled?'reserve_guarded_conversation_turn':'reserve_conversation_turn',{p_widget_id:widgetId,p_token_hash:tokenHash,p_event_key:eventKey,p_message:message})
  if(result?.status==='reserved') pending.set(result.id,{message,started:clock()})
  return result
 },
 async context(id){
  if(!pending.has(id)) throw new Error('Unknown reservation')
  return rpc('get_conversation_context',{p_lease_id:id})
 },
 async authorizeHandover(id){
  if(!pending.has(id)) throw new Error('Unknown reservation')
  return rpc('authorize_ice_handover',{p_lease_id:id})
 },
 async authorizeModel(id,tokens){
  if(!pending.has(id)) throw new Error('Unknown reservation')
  const decision=await (trialScope===null?rpc('reserve_ice_model_attempt',{p_lease_id:id,p_tokens:tokens}):rpc('reserve_preview_trial_ice_model_attempt',{p_lease_id:id,p_tokens:tokens,p_qa_business_id:trialScope}))
  if(trialScope!==null&&decision?.allow===true)pending.get(id).needsReceipt=true
  return decision
 },
 async commit(id,result){
  const turn=pending.get(id)
  if(!turn) throw new Error('Unknown reservation')
  if(turn.needsReceipt){
   const receipt=await rpc('record_preview_trial_ice_usage',{p_lease_id:id,p_qa_business_id:trialScope,p_actual_tokens:reportedUsageTokens(result.usage)})
   verifyReceipt(receipt,{allowNotScoped:true})
   turn.needsReceipt=false
  }
  const args={p_lease_id:id,p_message:turn.message,p_reply:result.reply,p_budget:result.budget??null,p_timeline:result.timeline??null,p_input_tokens:result.usage?.prompt_tokens??null,p_output_tokens:result.usage?.completion_tokens??null,p_processing_time_ms:Math.max(0,Math.round(clock()-turn.started)),p_model:result.denialReason?null:model,p_requires_human_review:result.requiresHumanReview===true}
  const guardedArgs={...args,p_productive:result.productive===true,p_fallback:result.fallback===true,p_denial_reason:result.denialReason??null}
  const saved=result.guarded===true? (salesDecisionsEnabled && guardrailsEnabled ? await rpc('complete_guarded_ice_turn_with_sales_decision',{...guardedArgs,p_sales_action:result.salesDecision?.action??null,p_sales_reason:result.salesDecision?.reason??null}) : await rpc('complete_guarded_ice_turn',guardedArgs)):await rpc('complete_conversation_turn',args)
  pending.delete(id)
  return saved
 },
 async release(id){
  if(!pending.has(id)) return false
  try{return await rpc('release_conversation_turn',{p_lease_id:id})}finally{pending.delete(id)}
 }
 }
}
