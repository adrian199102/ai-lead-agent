// Advisory classification only. Never treats budget/timeline as purchase consent.
export function assessCustomerReadiness({result={},state={},message=''}={}) {
 const known=v=>typeof v==='string'&&v.trim().length>0
 const usable=result.denied!==true&&result.fallback!==true&&result.productive!==false&&result.requiresHumanReview!==true
 const budgetKnown=known(state.budget)||(usable&&known(result.budget))
 const timelineKnown=known(state.timeline)||(usable&&known(result.timeline))
 const qualification=budgetKnown&&timelineKnown?'constraints_recorded':budgetKnown||timelineKnown?'partial':'unknown'
 const output=(readiness,reason)=>({qualification,readiness,reason})
 if(!usable) return output('undetermined','turn_not_eligible')
 const input=typeof message==='string'?message.trim():''
 // Narrow affirmative patterns; no inference from model labels or historical suggestions.
 if(/^(?:i am|i'm|we are|we're) ready to (?:proceed|move forward|purchase|buy)[.!]?$/i.test(input)||/^(?:i|we) (?:want|would like) to (?:proceed|move forward)[.!]?$/i.test(input)) return output('expressed_interest','explicit_proceed_interest')
 return output('undetermined','no_explicit_readiness_signal')
}
