import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewSandboxPayment,reviewSandboxPaymentBatch} from '../src/services/paddleSandboxPaymentReview.js'
const id=(prefix,c)=>prefix+'_'+c.repeat(26)
const link={event_id:id('evt','a'),business_id:'11111111-1111-4111-8111-111111111111',attempt_id:'22222222-2222-4222-8222-222222222222',transaction_id:id('txn','b'),subscription_id:id('sub','c'),customer_id:id('ctm','d'),price_id:id('pri','e')}
const env={VERCEL:'1',VERCEL_ENV:'preview',PADDLE_ENVIRONMENT:'sandbox',SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_QA_BUSINESS_ID:link.business_id,PADDLE_API_KEY:'pdl_sdbx_apikey_synthetic',PADDLE_STARTER_PRICE_ID:link.price_id}
const nowMs=Date.parse('2027-01-22T12:00:00Z')
const tx=()=>({id:link.transaction_id,origin:'subscription_recurring',status:'completed',collection_mode:'automatic',subscription_id:link.subscription_id,customer_id:link.customer_id,currency_code:'USD',discount_id:null,custom_data:null,
 items:[{quantity:1,price:{id:link.price_id,unit_price:{currency_code:'USD',amount:'2900'},billing_cycle:{interval:'month',frequency:1},trial_period:null},proration:null}],
 billing_period:{starts_at:'2027-01-22T11:00:00Z',ends_at:'2027-02-22T11:00:00Z'},details:{totals:{currency_code:'USD',subtotal:'2589',tax:'311',total:'2900',grand_total:'2900',discount:'0',credit:'0',credit_to_balance:'0',balance:'0'}},
 payments:[{status:'captured',amount:'2900',error_code:null,payment_attempt_id:'33333333-3333-4333-8333-333333333333'}]})
const adj=()=>({id:id('adj','f'),transaction_id:link.transaction_id,subscription_id:link.subscription_id,customer_id:link.customer_id,currency_code:'USD',action:'refund',status:'approved',type:'partial',reason:'not returned'})

const config={...env,PADDLE_SANDBOX_PAYMENT_REVIEW_ENABLED:'true'}
const setup=(operation,overrides={})=>{
 const calls=[],renewal=operation==='renewal'
 const db={rpc:async(name,args)=>{calls.push(name);if(name.startsWith('lookup_')){assert.deepEqual(args,{p_event_id:link.event_id,p_business_id:link.business_id});return {data:link}}
 assert.equal(name,renewal?'record_sandbox_renewal_evidence':'record_sandbox_adjustment_review');assert.equal(args.p_transaction_id,link.transaction_id);assert.equal(args.p_business_id,link.business_id)
 if(renewal)assert.equal(args.p_amount_minor,2900);else assert.deepEqual(args.p_adjustments,[])
 return {data:'recorded'}}}
 const result=reviewSandboxPayment({db,env:config,businessId:link.business_id,eventId:link.event_id,operation,nowMs,reauthorize:async()=>{calls.push('auth');return true},
 fetchImpl:async()=>{calls.push('provider');return {ok:true,json:async()=>renewal?{data:tx()}:{data:[],meta:{pagination:{has_more:false}}}}},...overrides})
 return {result,calls}
}
test('both pipelines use only trusted RPCs, provider and owner recheck',async()=>{
 for(const operation of ['renewal','adjustments']){
  const {result,calls}=setup(operation);assert.deepEqual(await result,{status:200,result:'recorded'})
  assert.deepEqual(calls,[operation==='renewal'?'lookup_sandbox_renewal_event':'lookup_sandbox_adjustment_review','provider','auth',operation==='renewal'?'record_sandbox_renewal_evidence':'record_sandbox_adjustment_review'])
 }
})
test('both pipelines deny disabled, foreign, simulated or invalid operation before lookup',async()=>{
 for(const [overrides,status] of [[{env},404],[{businessId:'33333333-3333-4333-8333-333333333333'},404],[{eventId:id('ntfsimevt','x')},400],[{operation:'invalid'},400]]){
  const {result,calls}=setup('renewal',overrides);assert.equal((await result).status,status);assert.deepEqual(calls,[])
 }
})
test('revoked owner and incomplete adjustment list never write',async()=>{
 let r=setup('renewal',{reauthorize:async()=>false});assert.equal((await r.result).status,403);assert.deepEqual(r.calls,['lookup_sandbox_renewal_event','provider'])
 r=setup('adjustments',{fetchImpl:async()=>({ok:true,json:async()=>({data:[],meta:{pagination:{has_more:true}}})})});assert.equal((await r.result).status,409);assert.deepEqual(r.calls,['lookup_sandbox_adjustment_review'])
})
test('unlinked, duplicate, gap and conflict outcomes fail safely',async()=>{
 for(const [data,status] of [[null,404],['duplicate',200],['gap',409],['conflict',409],['unexpected',503]]){
  const {result}=setup('renewal',{db:{rpc:async(name)=>name.startsWith('lookup_')?{data:data===null?null:link}:{data}}});assert.equal((await result).status,status)
 }
})

test('two paid-tenant candidate lookup cannot substitute provider customer or subscription',async()=>{
 for(const foreign of [{subscription_id:id('sub','z')},{customer_id:id('ctm','z')}]) {
  let writes=0,reads=0
  const result=await reviewSandboxPayment({env:config,businessId:link.business_id,eventId:link.event_id,operation:'renewal',nowMs,
   db:{rpc:async name=>{if(name.startsWith('lookup_'))return {data:link};writes++;return {data:'recorded'}}},
   fetchImpl:async()=>{reads++;return {ok:true,json:async()=>({data:{...tx(),...foreign}})}} ,
   reauthorize:async()=>true})
  assert.deepEqual(result,{status:409,result:'unverified'});assert.equal(reads,1);assert.equal(writes,0)
 }
})
test('combined review uses real verifier pipeline, preserves reduced refund evidence only',async()=>{
 const calls=[],writes=[]
 const result=await reviewSandboxPaymentBatch({env:config,businessId:link.business_id,eventId:link.event_id,operation:'renewal_and_adjustments',nowMs,
  db:{rpc:async(name,args)=>{calls.push(name);if(name.startsWith('lookup_'))return {data:link};writes.push(args);return {data:'recorded'}}},
  fetchImpl:async(url,options)=>{assert.equal(options.method,'GET');assert.equal(options.redirect,'error');calls.push('provider');return {ok:true,json:async()=>url.includes('/transactions/')?{data:tx()}:{data:[adj()],meta:{pagination:{has_more:false}}}}},
  reauthorize:async()=>{calls.push('auth');return true}})
 assert.deepEqual(result,{status:200,result:'reviewed'})
 assert.deepEqual(calls,['lookup_sandbox_renewal_event','provider','auth','record_sandbox_renewal_evidence','lookup_sandbox_adjustment_review','provider','auth','record_sandbox_adjustment_review'])
 assert.equal(writes.length,2);assert.deepEqual(writes[1].p_adjustments,[{id:adj().id,action:'refund',status:'approved',type:'partial'}])
 assert.equal(writes[0].p_business_id,link.business_id);assert.equal(writes[1].p_business_id,link.business_id)
})
test('revocation between real combined review stages is partial, never retries or writes adjustment',async()=>{
 let checks=0,requests=0;const writes=[]
 const result=await reviewSandboxPaymentBatch({env:config,businessId:link.business_id,eventId:link.event_id,operation:'renewal_and_adjustments',nowMs,
  db:{rpc:async(name)=>{if(name.startsWith('lookup_'))return {data:link};writes.push(name);return {data:'recorded'}}},
  fetchImpl:async(url)=>{requests++;return {ok:true,json:async()=>url.includes('/transactions/')?{data:tx()}:{data:[],meta:{pagination:{has_more:false}}}}},
  reauthorize:async()=>++checks===1})
 assert.deepEqual(result,{status:403,result:'partial'})
 assert.deepEqual(writes,['record_sandbox_renewal_evidence']);assert.equal(requests,2);assert.equal(checks,2)
})
