// Advisory only: never authorizes model dispatch, writes, or external actions.
// Database qualification and ICE decisions remain authoritative.
export function selectSalesAction({result={},state={},message=''}={}) {
 const decision=(action,reason)=>({action,reason})
 if(result.denied===true) return decision('defer','guardrail_denial')
 if(result.requiresHumanReview===true) return decision('human_review','review_requested')
 if(result.fallback===true) return decision('clarify','model_fallback')
 if(result.productive===false) return decision('clarify','unproductive_input')
 const intent=typeof result.intent==='string'?result.intent.trim().toLowerCase().replace(/[ -]+/g,'_'):''
 const input=typeof message==='string'?message.trim():''
 if(/^(?:can you |could you |please )?(?:summari[sz]e|recap)\b/i.test(input)) return decision('summarize','summary_requested')
 if(['summary','requirements_summary','recap'].includes(intent)) return decision('summarize','summary_requested')
 if(['service_inquiry','pricing_inquiry','product_inquiry','question','information_request'].includes(intent)) return decision('answer_inquiry','customer_question')
 if(['recommendation','solution_recommendation'].includes(intent)) return decision('recommend_solution','recommendation_requested')
 if(['qualification','budget','timeline','budget_update','timeline_update'].includes(intent)||result.budget||result.timeline){
  const known=v=>typeof v==='string'&&v.trim().length>0
  if(known(result.budget)||known(state.budget)){
   if(known(result.timeline)||known(state.timeline)) return decision('review_requirements','constraints_recorded')
  }
  return decision('continue_qualification','constraints_incomplete')
 }
 return decision('discover_requirements','intent_unmapped')
}
