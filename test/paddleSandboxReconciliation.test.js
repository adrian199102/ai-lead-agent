import test from 'node:test'
import assert from 'node:assert/strict'
import { verifySandboxInitialPayment } from '../src/services/paddleSandboxReconciliation.js'
const pid=p=>'pri_'+p.repeat(26), xid=(prefix,c)=>prefix+'_'+c.repeat(26)
const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222'
const env={VERCEL:'1',VERCEL_ENV:'preview',PADDLE_ENVIRONMENT:'sandbox',PADDLE_API_KEY:'pdl_sdbx_apikey_mock',PADDLE_STARTER_PRICE_ID:pid('a')}
const attempt={id:a,business_id:b,price_id:pid('a'),transaction_id:xid('txn','t')}
const event={event_id:xid('evt','e'),event_type:'transaction.completed',object_id:attempt.transaction_id}
const period={starts_at:'2026-12-21T00:00:00Z',ends_at:'2027-01-21T00:00:00Z'}
const nowMs=Date.parse('2026-12-22T00:00:00Z')
function fixtures(){
 const price={id:pid('a'),product_id:xid('pro','p'),unit_price:{currency_code:'USD',amount:'2900'},billing_cycle:{interval:'month',frequency:1},trial_period:null}
 const catalog={...price,status:'active',type:'standard',product:{id:price.product_id,status:'active',tax_category:'saas'},quantity:{minimum:1,maximum:1},unit_price_overrides:[]}
 const t={id:attempt.transaction_id,status:'completed',collection_mode:'automatic',custom_data:{checkout_attempt_id:a},currency_code:'USD',discount_id:null,customer_id:xid('ctm','c'),subscription_id:xid('sub','s'),items:[{price,quantity:1,proration:null}],billing_period:period,details:{totals:{currency_code:'USD',subtotal:'2900',tax:'290',discount:'0',total:'3190',grand_total:'3190',credit:'0',credit_to_balance:'0',balance:'0'}},payments:[{status:'captured',amount:'3190',error_code:null,payment_attempt_id:b}]}
 const s={id:t.subscription_id,customer_id:t.customer_id,status:'active',currency_code:'USD',collection_mode:'automatic',billing_cycle:price.billing_cycle,custom_data:{checkout_attempt_id:a},items:[{price,quantity:1,status:'active'}],current_billing_period:period}
 return structuredClone({catalog,t,s})
}
async function run(change=()=>{},overrides={}){
 const f=fixtures();change(f);const calls=[]
 const result=await verifySandboxInitialPayment({env,attempt,event,nowMs,fetchImpl:async(url,options)=>{
   calls.push(url);assert.equal(options.method,'GET');assert.equal(options.redirect,'error')
   assert.ok(url.startsWith('https://sandbox-api.paddle.com/'))
   return {ok:true,json:async()=>({data:url.includes('/prices/')?f.catalog:url.includes('/transactions/')?f.t:f.s})}
 },...overrides})
 return {result,calls}
}
test('verified candidate, no entitlement or sensitive payment details',async()=>{
 const {result,calls}=await run();assert.equal(result.status,'verified_candidate');assert.equal(result.amountMinor,3190);assert.equal(result.businessId,b);assert.equal(calls.length,3);assert.equal(result.allowBillableWork,undefined);assert.equal(result.payments,undefined)
})
test('tax-inclusive base accepted only with full capture',async()=>{
 const {result}=await run(({t})=>{Object.assign(t.details.totals,{subtotal:'2636',tax:'264',total:'2900',grand_total:'2900'});t.payments[0].amount='2900'});assert.equal(result.status,'verified_candidate')
})
for(const [name,change,reason] of [
 ['invalid catalog',({catalog})=>catalog.quantity.maximum=10,'provider_unavailable'],
 ['unpaid',({t})=>t.status='paid','transaction_mismatch'],
 ['wrong checkout reference',({t})=>t.custom_data.checkout_attempt_id=b,'transaction_mismatch'],
 ['wrong price',({t})=>t.items[0].price.id=pid('b'),'transaction_mismatch'],
 ['wrong quantity',({t})=>t.items[0].quantity=2,'transaction_mismatch'],
 ['currency mismatch',({t})=>t.currency_code='EUR','transaction_mismatch'],
 ['discount',({t})=>t.discount_id=xid('dsc','d'),'transaction_mismatch'],
 ['undercharge',({t})=>t.details.totals.subtotal='100','amount_mismatch'],
 ['credit',({t})=>t.details.totals.credit='1','amount_mismatch'],
 ['remaining balance',({t})=>t.details.totals.balance='1','amount_mismatch'],
 ['failed capture',({t})=>t.payments[0].status='error','payment_unconfirmed'],
 ['partial capture',({t})=>t.payments[0].amount='3000','payment_unconfirmed'],
 ['duplicate capture',({t})=>t.payments.push({...t.payments[0]}),'payment_unconfirmed'],
 ['wrong customer',({s})=>s.customer_id=xid('ctm','x'),'subscription_mismatch'],
 ['inactive subscription',({s})=>s.status='past_due','subscription_mismatch'],
 ['wrong subscription period',({s})=>s.current_billing_period={...period,ends_at:'2027-02-21T00:00:00Z'},'subscription_mismatch'],
 ['wrong subscription linkage',({s})=>s.custom_data.checkout_attempt_id=b,'subscription_mismatch']
]) test(name,async()=>assert.deepEqual((await run(change)).result,{status:'unverified',reason}))
for(const [name,overrides,reason] of [
 ['production denied',{env:{...env,VERCEL_ENV:'production'}},'sandbox_unavailable'],
 ['simulation denied',{event:{...event,event_id:xid('ntfsimevt','q')}},'platform_event_required'],
 ['unbound checkout denied',{attempt:{...attempt,transaction_id:null}},'checkout_unbound'],
 ['unrelated transaction denied',{event:{...event,object_id:xid('txn','z')}},'platform_event_required']
]) test(name,async()=>{const {result,calls}=await run(()=>{},overrides);assert.deepEqual(result,{status:'unverified',reason});assert.equal(calls.length,0)})
test('provider failure does not leak exception',async()=>assert.deepEqual((await run(()=>{},{fetchImpl:async()=>{throw Error('mock-secret')}})).result,{status:'unverified',reason:'provider_unavailable'}))

import { reconcileSandboxInitialPayment } from '../src/services/paddleSandboxSettlement.js'
const reconEnv={...env,SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_RECONCILIATION_ENABLED:'true'}
async function reconcile({changedEnv=reconEnv,businessId=b,eventId=event.event_id,lookup={attempt,event},saved='recorded',change=()=>{}}={}){
 const f=fixtures();change(f);const rpcCalls=[],fetchCalls=[]
 const db={rpc:async(name,args)=>{rpcCalls.push({name,args});return {data:name==='lookup_sandbox_initial_payment'?lookup:saved}}}
 const result=await reconcileSandboxInitialPayment({db,env:changedEnv,businessId,eventId,nowMs,fetchImpl:async(url)=>{fetchCalls.push(url);return {ok:true,json:async()=>({data:url.includes('/prices/')?f.catalog:url.includes('/transactions/')?f.t:f.s})}}})
 return {result,rpcCalls,fetchCalls}
}
test('reconciliation persists only verified evidence with minimized response',async()=>{
 const {result,rpcCalls,fetchCalls}=await reconcile();assert.deepEqual(result,{status:200,result:'recorded'});assert.equal(rpcCalls.length,2);assert.equal(fetchCalls.length,3);assert.equal(rpcCalls[1].name,'record_sandbox_initial_payment_evidence');assert.equal(rpcCalls[1].args.p_amount_minor,3190);assert.equal(rpcCalls[1].args.p_attempt_id,a)
})
test('database duplicate is successful no-op',async()=>assert.deepEqual((await reconcile({saved:'duplicate'})).result,{status:200,result:'duplicate'}))
test('database conflicting provider linkage is rejected',async()=>assert.deepEqual((await reconcile({saved:'conflict'})).result,{status:409,result:'unverified'}))
test('foreign workspace and missing event denied before Paddle',async()=>{for(const input of [{businessId:a},{lookup:null}]){const x=await reconcile(input);assert.equal(x.result.status,404);assert.equal(x.fetchCalls.length,0);assert.equal(x.rpcCalls.length,1)}})
test('simulation id, disabled flag, production database rejected before any RPC',async()=>{for(const input of [{eventId:xid('ntfsimevt','q')},{changedEnv:{...reconEnv,PADDLE_SANDBOX_RECONCILIATION_ENABLED:'false'}},{changedEnv:{...reconEnv,SUPABASE_URL:'https://sxtqlsbdhwppusilpfyg.supabase.co'}},{changedEnv:{...reconEnv,VERCEL_ENV:'production'}}]){const x=await reconcile(input);assert.ok([400,404].includes(x.result.status));assert.equal(x.rpcCalls.length,0);assert.equal(x.fetchCalls.length,0)}})
test('provider mismatch never writes',async()=>{const x=await reconcile({change:({t})=>t.status='past_due'});assert.equal(x.result.status,409);assert.equal(x.rpcCalls.length,1)})
