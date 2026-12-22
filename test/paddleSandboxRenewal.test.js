import test from 'node:test'
import assert from 'node:assert/strict'
import {verifySandboxRenewal,verifySandboxAdjustmentReview} from '../src/services/paddleSandboxRenewal.js'
const id=(prefix,c)=>prefix+'_'+c.repeat(26)
const link={event_id:id('evt','a'),business_id:'11111111-1111-4111-8111-111111111111',attempt_id:'22222222-2222-4222-8222-222222222222',transaction_id:id('txn','b'),subscription_id:id('sub','c'),customer_id:id('ctm','d'),price_id:id('pri','e')}
const env={VERCEL:'1',VERCEL_ENV:'preview',PADDLE_ENVIRONMENT:'sandbox',SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_QA_BUSINESS_ID:link.business_id,PADDLE_API_KEY:'pdl_sdbx_apikey_synthetic',PADDLE_STARTER_PRICE_ID:link.price_id}
const nowMs=Date.parse('2027-01-22T12:00:00Z')
const tx=()=>({id:link.transaction_id,origin:'subscription_recurring',status:'completed',collection_mode:'automatic',subscription_id:link.subscription_id,customer_id:link.customer_id,currency_code:'USD',discount_id:null,custom_data:null,
 items:[{quantity:1,price:{id:link.price_id,unit_price:{currency_code:'USD',amount:'2900'},billing_cycle:{interval:'month',frequency:1},trial_period:null},proration:null}],
 billing_period:{starts_at:'2027-01-22T11:00:00Z',ends_at:'2027-02-22T11:00:00Z'},details:{totals:{currency_code:'USD',subtotal:'2589',tax:'311',total:'2900',grand_total:'2900',discount:'0',credit:'0',credit_to_balance:'0',balance:'0'}},
 payments:[{status:'captured',amount:'2900',error_code:null,payment_attempt_id:'33333333-3333-4333-8333-333333333333'}]})
const adj=()=>({id:id('adj','f'),transaction_id:link.transaction_id,subscription_id:link.subscription_id,customer_id:link.customer_id,currency_code:'USD',action:'refund',status:'approved',type:'partial',reason:'not returned'})
const run=(fn,data,overrides={})=>fn({env,link,nowMs,fetchImpl:async(url,opts)=>{assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(url,fn===verifySandboxRenewal?'https://sandbox-api.paddle.com/transactions/'+link.transaction_id:'https://sandbox-api.paddle.com/adjustments?transaction_id='+link.transaction_id+'&per_page=50');return {ok:true,json:async()=>data}},...overrides})
test('renewal proves captured recurring payment and exact linkage; null recurring custom data supported',async()=>{
 let r=await run(verifySandboxRenewal,{data:tx()});assert.equal(r.status,'verified_candidate');assert.equal(r.amountMinor,2900)
 r=await run(verifySandboxRenewal,{data:{...tx(),custom_data:{checkout_attempt_id:link.attempt_id}}});assert.equal(r.status,'verified_candidate')
})
test('renewal rejects failed, one-time, foreign, underpaid and malformed transactions',async()=>{
 for(const patch of [{origin:'subscription_charge'},{origin:'subscription_update'},{status:'past_due'},{status:'paid'},{subscription_id:id('sub','z')},{customer_id:id('ctm','z')},{custom_data:{}},{payments:[]},{discount_id:'discount'},{items:[]},{billing_period:null}]){
  assert.equal((await run(verifySandboxRenewal,{data:{...tx(),...patch}})).status,'unverified')
 }
 const t=tx();t.payments[0].amount='100';assert.equal((await run(verifySandboxRenewal,{data:t})).status,'unverified')
})
test('review accepts complete empty list and reduces supported adjustment history',async()=>{
 let r=await run(verifySandboxAdjustmentReview,{data:[],meta:{pagination:{has_more:false}}});assert.deepEqual(r.adjustments,[])
 const a=adj();r=await run(verifySandboxAdjustmentReview,{data:[a],meta:{pagination:{has_more:false}}});assert.deepEqual(r.adjustments,[{id:a.id,action:a.action,status:a.status,type:a.type}]);assert.equal(r.checkedAt,new Date(nowMs).toISOString())
 for(const action of ['credit','chargeback','chargeback_reverse','chargeback_warning','chargeback_warning_reverse','credit_reverse'])assert.equal((await run(verifySandboxAdjustmentReview,{data:[{...a,action}],meta:{pagination:{has_more:false}}})).status,'verified_candidate')
})
test('review rejects incomplete pagination, unknown states, duplicate IDs or foreign records',async()=>{
 for(const response of [{data:[],meta:{pagination:{has_more:true}}},{data:[]},{data:[adj(),adj()],meta:{pagination:{has_more:false}}},{data:[{...adj(),transaction_id:id('txn','z')}],meta:{pagination:{has_more:false}}},{data:[{...adj(),status:'unknown'}],meta:{pagination:{has_more:false}}}]){
  assert.equal((await run(verifySandboxAdjustmentReview,response)).status,'unverified')
 }
})
test('both verifiers reject foreign sandbox, live and simulation before provider access',async()=>{
 for(const fn of [verifySandboxRenewal,verifySandboxAdjustmentReview]){
  for(const overrides of [{env:{...env,VERCEL_ENV:'production'}},{env:{...env,SUPABASE_URL:'https://sxtqlsbdhwppusilpfyg.supabase.co'}},{link:{...link,business_id:'33333333-3333-4333-8333-333333333333'}},{link:{...link,event_id:id('ntfsimevt','a')}}]){
   assert.equal((await run(fn,{}, {...overrides,fetchImpl:()=>assert.fail('provider called')})).status,'unverified')
  }
  assert.equal((await run(fn,{}, {fetchImpl:async()=>({ok:false})})).status,'unverified')
 }
})
