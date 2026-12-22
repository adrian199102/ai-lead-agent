import { conversationAgent } from '../agents/conversationAgent.js'
import { selectSalesAction } from './salesDecision.js'
import { assessCustomerReadiness } from './customerReadiness.js'

// High-precision explicit requests; ambiguous language remains with the conversation model.
export function requestsHumanHandover(message) {
 const s=message.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()
 if (/\b(?:don't|do not|doesn't|does not|no need|not want|never|without|rather not|not necessary)\b/.test(s)) return false
 const target=String.raw`(?:a |an |the |your |someone from (?:the |your )?)?(?:real person|actual person|human(?: representative| agent| being)?|(?:sales|support|customer service|customer) (?:representative|rep|agent|team)|(?:live |human |support |sales )?agent|representative|contact person|point of contact|manager|supervisor|customer service|support team|sales team)`
 const request=String.raw`(?:i (?:would like|want|need|would rather|prefer) to (?:speak|talk|chat) (?:with|to) |i would rather (?:speak|talk|chat) (?:with|to) |(?:can|could|may) i (?:please )?(?:speak|talk|chat) (?:with|to) |(?:i (?:would like|want|need) to |(?:can|could|may) i (?:please )?)(?:contact|call|reach) |(?:can you |could you )?(?:please )?(?:connect|transfer|put) me (?:with|to|through to) |(?:let me) (?:speak|talk|chat) (?:with|to) |get me )`
 const english=new RegExp('^(?:(?:hi|hello|hey)[,! ]+)?(?:please +)?'+request+target+'(?: please| now)?[.!?]*$')
 const filipino=/^(?:pwede|puwede|maaari) (?:po )?(?:ba )?(?:akong|ako makipag|ako na)? ?(?:makausap|usap(?:in)?|makipag-usap sa) (?:ang |ng |isang )?(?:totoong tao|tao|live agent|human agent|representative)(?: po)?[.!?]*$/
 return english.test(s)||filipino.test(s)
}

// Store contract: reserve atomically validates session, tenant, limits and payload hash,
// returns an existing completed result, a busy status, or an exclusive reservation.
// Context is loaded server-side within that reservation; never accept it from the browser.
// commit must atomically persist inbound/outbound, assessment, usage and replay result.
// release must be conditional on reservation ownership and safe after an ambiguous commit.
export async function orchestrateConversation({widgetId,tokenHash,eventKey,message}, {store,agent=conversationAgent,guardrailsEnabled=false}) {
 if(typeof message!=='string'||!message.trim()||message.length>4000) throw new TypeError('Invalid message')
 if(typeof eventKey!=='string'||!/^[-_a-zA-Z0-9]{8,100}$/.test(eventKey)) throw new TypeError('Invalid event key')
 if(typeof tokenHash!=='string'||!/^[a-f0-9]{64}$/i.test(tokenHash)) throw new TypeError('Invalid token hash')
 const reservation=await store.reserve({widgetId,tokenHash,eventKey,message:message.trim()})
 if(reservation.status==='completed') return reservation.result
 if(reservation.status==='busy') return {status:'busy'}
 if(reservation.status!=='reserved'||!reservation.id) throw new Error('Conversation reservation denied')
 try {
  if(guardrailsEnabled && requestsHumanHandover(message)) {
   const decision=await store.authorizeHandover(reservation.id)
   if(decision?.allow!==false || !['human_review','human_follow_up','completed','blocked','turn_limit','token_limit','no_progress','model_failure'].includes(decision.reason)) throw new Error('Handover authorization denied')
   return await store.commit(reservation.id,{guarded:true,customerReadiness:assessCustomerReadiness({result:{denied:true}}),salesDecision:selectSalesAction({result:decision.reason==='human_review'?{requiresHumanReview:true}:{denied:true}}),denialReason:decision.reason,reply:'AI assistance is paused. Your message has been recorded.',productive:true,fallback:false})
  }
  const context=await store.context(reservation.id)
  let authorized=false, attempted=false, denialReason=null
  const authorize=guardrailsEnabled?async tokens=>{
   if(attempted) throw new Error('Repeated model authorization')
   attempted=true
   const decision=await store.authorizeModel(reservation.id,tokens)
   authorized=decision?.allow===true
   if(!authorized) denialReason=decision?.reason??null
   return decision
  }:undefined
  const result=await agent({message:message.trim(),history:context.history??[],state:context.state??{},knowledge:context.knowledge??[]},{authorize,assessQuality:guardrailsEnabled})
  if(guardrailsEnabled&&result.denied&&attempted&&!authorized&&denialReason&&result.guardrailReason===denialReason) {
   return await store.commit(reservation.id,{guarded:true,customerReadiness:assessCustomerReadiness({result:{denied:true}}),salesDecision:selectSalesAction({result:{denied:true}}),denialReason,reply:'AI assistance is paused. Your message has been recorded.',productive:false,fallback:false})
  }
  if(guardrailsEnabled&&(!authorized||result.denied)) throw Object.assign(new Error('Model dispatch denied'),{code:'ICE_GUARDRAIL_DENIED'})
  // Advisory metadata only; persistence and public response remain unchanged.
  const salesDecision=selectSalesAction({result,state:context.state??{},message:message.trim()})
  const customerReadiness=assessCustomerReadiness({result,state:context.state??{},message:message.trim()})
  return await store.commit(reservation.id,{salesDecision,customerReadiness,reply:result.reply,intent:result.intent,budget:result.budget,timeline:result.timeline,requiresHumanReview:result.requiresHumanReview,usage:result.usage,fallback:result.fallback,productive:result.productive,guarded:guardrailsEnabled})
 } catch(error) {
  try { await store.release(reservation.id) } catch { /* lease expiry is the recovery path */ }
  throw error
 }
}
