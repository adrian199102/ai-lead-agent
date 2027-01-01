// Pure policy; persistence and exclusive reservation are required before calling the model.
export const ICE_LIMITS=Object.freeze({maxTurns:15,maxTokens:7000,maxUnproductive:3,maxFailures:2})
export function beforeAI(state, reservedTokens) {
 if(!state || !['active','human_follow_up','blocked','completed'].includes(state.status)) throw new Error('Missing guardrail state')
 for(const key of ['attempts','tokens','unproductive','failures']) if(!Number.isSafeInteger(state[key])||state[key]<0) throw new Error('Invalid guardrail counter')
 if(!Number.isSafeInteger(reservedTokens)||reservedTokens<1) throw new Error('Invalid token reservation')
 if(state.status!=='active') return {allow:false,reason:state.status}
 if(state.attempts>=ICE_LIMITS.maxTurns) return {allow:false,reason:'turn_limit'}
 if(state.tokens+reservedTokens>ICE_LIMITS.maxTokens) return {allow:false,reason:'token_limit'}
 if(state.unproductive>=ICE_LIMITS.maxUnproductive) return {allow:false,reason:'no_progress'}
 if(state.failures>=ICE_LIMITS.maxFailures) return {allow:false,reason:'model_failure'}
 return {allow:true}
}
export function afterAI(state,result) {
 const failed=result?.fallback===true
 const unproductive=failed||result?.productive!==true
 const counters={unproductive:unproductive?state.unproductive+1:0,failures:failed?state.failures+1:0}
 const reason=result?.requiresHumanReview===true?'human_review':counters.failures>=ICE_LIMITS.maxFailures?'model_failure':counters.unproductive>=ICE_LIMITS.maxUnproductive?'no_progress':null
 return {...counters,reason,discardExtraction:unproductive||reason!==null}
}
