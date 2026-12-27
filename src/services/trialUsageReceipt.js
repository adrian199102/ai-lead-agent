// Provider metadata only, never customer-submitted usage or an invoice.
export function reportedUsageTokens(usage) {
 const a=usage?.prompt_tokens,b=usage?.completion_tokens
 if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>2147483647||b>2147483647||a+b<1) return null
 if(usage.total_tokens!==undefined&&usage.total_tokens!==a+b) return null
 return a+b
}
export function verifyReceipt(result,{allowNotScoped=false}={}) {
 if(['within_reservation','duplicate','overrun','unknown'].includes(result)||(allowNotScoped&&result==='not_scoped'))return
 throw new Error('Trial usage receipt unavailable')
}
// Keep the original extractor interface unchanged when trial admission is off.
// Capture usage even if the provider response cannot be parsed; an ambiguous
// response records unknown and holds subsequent trial model calls.
export async function extractWithTrialReceipt(extract,message,db,{businessId,operation,eventKey}) {
 let usage=null,result,error,failed=false
 try{result=await extract(message,{onUsage:value=>{usage=value}})}
 catch(e){failed=true;error=e}
 const {data,error:rpcError}=await db.rpc('record_trial_api_usage',{
  p_business_id:businessId,p_source:operation,p_work_key:eventKey,p_actual_tokens:reportedUsageTokens(usage)
 })
 if(rpcError)throw new Error('Trial usage receipt unavailable')
 verifyReceipt(data)
 if(failed)throw error
 return result
}
