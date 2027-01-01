import { matchesTrialScope } from './trialAdmission.js'
export async function reserveApiExtraction(db, {businessId,userId,sessionId,operation,eventKey,payloadHash,leadId=null,trialScope=null,tokens=null}) {
  try {
    const scoped=matchesTrialScope(trialScope,businessId)
    if(scoped&&(!Number.isInteger(tokens)||tokens<1||tokens>7000)) return {status:503,error:'Request admission unavailable'}
    const {data,error}=await db.rpc(scoped?'reserve_trial_api_extraction':'reserve_api_extraction',{
      p_business_id:businessId,p_user_id:userId,p_session_id:sessionId,
      p_operation:operation,p_event_key:eventKey,p_payload_hash:payloadHash,p_lead_id:leadId,...(scoped?{p_tokens:tokens}:{})
    })
    if(error) return {status:503,error:'Request admission unavailable'}
    switch(data) {
      case 'reserved': return {status:200,admitted:true}
      case 'completed': return {status:200,admitted:false,completed:true}
      case 'busy': return {status:409,error:'Request in progress',retryAfter:2}
      case 'closed': return {status:409,error:'Request closed'}
      case 'uncertain': return {status:409,error:'Request requires reconciliation'}
      case 'conflict': return {status:409,error:'Idempotency key conflict'}
      case 'unauthorized': return {status:401,error:'Unauthorized'}
      case 'forbidden': return {status:403,error:'Forbidden'}
      case 'not_found': return {status:404,error:'Lead or qualification state not found'}
      default: return {status:503,error:'Request admission unavailable'}
    }
  } catch {
    return {status:503,error:'Request admission unavailable'}
  }
}
