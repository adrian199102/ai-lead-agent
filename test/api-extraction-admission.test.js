import test from 'node:test'
import assert from 'node:assert/strict'
import {reserveApiExtraction} from '../supabase/drafts/api-extraction-admission.mjs'
const input={businessId:'tenant',userId:'user',sessionId:'session',operation:'inbound',eventKey:'event',payloadHash:'a'.repeat(64),leadId:'lead'}
for(const [data,expected] of [
 ['reserved',{status:200,admitted:true}],
 ['completed',{status:200,admitted:false,completed:true}],
 ['busy',{status:409,error:'Request in progress',retryAfter:2}],
 ['closed',{status:409,error:'Request closed'}],
 ['uncertain',{status:409,error:'Request requires reconciliation'}],
 ['conflict',{status:409,error:'Idempotency key conflict'}],
 ['unauthorized',{status:401,error:'Unauthorized'}],
 ['forbidden',{status:403,error:'Forbidden'}],
 ['not_found',{status:404,error:'Lead or qualification state not found'}],
 [null,{status:503,error:'Request admission unavailable'}],
 [true,{status:503,error:'Request admission unavailable'}],
 [{status:'reserved'},{status:503,error:'Request admission unavailable'}]
]){
 test('admission response '+JSON.stringify(data),async()=>{
  let calls=0
  const result=await reserveApiExtraction({rpc:async(name,args)=>{
   calls++
   assert.equal(name,'reserve_api_extraction')
   assert.deepEqual(args,{p_business_id:'tenant',p_user_id:'user',p_session_id:'session',p_operation:'inbound',p_event_key:'event',p_payload_hash:'a'.repeat(64),p_lead_id:'lead'})
   return {data,error:null}
  }},input)
  assert.deepEqual(result,expected)
  assert.equal(calls,1)
 })
}
test('database errors and exceptions fail closed',async()=>{
 for(const rpc of [async()=>({data:'reserved',error:{message:'private detail'}}),async()=>{throw new Error('private detail')}]){
  assert.deepEqual(await reserveApiExtraction({rpc},input),{status:503,error:'Request admission unavailable'})
 }
})
