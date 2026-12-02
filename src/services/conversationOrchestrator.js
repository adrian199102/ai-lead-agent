import { conversationAgent } from '../agents/conversationAgent.js'

// Deliberately narrow English-language explicit requests; ambiguous requests go to the model.
export function requestsHumanHandover(message) {
 const s=message.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").trim()
 if (/\b(?:don't|do not|doesn't|does not|no need|not want|never|without|rather not)\b/.test(s)) return false
 const target='(?:a |an |the |your )?(?:real person|human(?: representative| agent| being)?|(?:sales|support|customer service) representative|(?:live |human |support |sales )?agent|representative)'
 return new RegExp('^(?:(?:hi|hello|hey)[,! ]+)?(?:please +)?(?:i (?:would like|want|need) to (?:speak|talk|chat) (?:with|to) |(?:can|could|may) i (?:please )?(?:speak|talk|chat) (?:with|to) |(?:can you |could you )?(?:please )?(?:connect|transfer|put) me (?:with|to|through to) |(?:let me|please let me) (?:speak|talk|chat) (?:with|to) )'+target+'(?: please)?[.!?]*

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
   return await store.commit(reservation.id,{guarded:true,denialReason:decision.reason,reply:'AI assistance is paused. Your message has been recorded.',productive:true,fallback:false})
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
   return await store.commit(reservation.id,{guarded:true,denialReason,reply:'AI assistance is paused. Your message has been recorded.',productive:false,fallback:false})
  }
  if(guardrailsEnabled&&(!authorized||result.denied)) throw Object.assign(new Error('Model dispatch denied'),{code:'ICE_GUARDRAIL_DENIED'})
  return await store.commit(reservation.id,{reply:result.reply,intent:result.intent,budget:result.budget,timeline:result.timeline,requiresHumanReview:result.requiresHumanReview,usage:result.usage,fallback:result.fallback,productive:result.productive,guarded:guardrailsEnabled})
 } catch(error) {
  try { await store.release(reservation.id) } catch { /* lease expiry is the recovery path */ }
  throw error
 }
}
).test(s)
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
   return await store.commit(reservation.id,{guarded:true,denialReason,reply:'AI assistance is paused. Your message has been recorded.',productive:false,fallback:false})
  }
  if(guardrailsEnabled&&(!authorized||result.denied)) throw Object.assign(new Error('Model dispatch denied'),{code:'ICE_GUARDRAIL_DENIED'})
  return await store.commit(reservation.id,{reply:result.reply,intent:result.intent,budget:result.budget,timeline:result.timeline,requiresHumanReview:result.requiresHumanReview,usage:result.usage,fallback:result.fallback,productive:result.productive,guarded:guardrailsEnabled})
 } catch(error) {
  try { await store.release(reservation.id) } catch { /* lease expiry is the recovery path */ }
  throw error
 }
}
