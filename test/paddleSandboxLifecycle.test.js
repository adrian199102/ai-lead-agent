import test from 'node:test'
import assert from 'node:assert/strict'
import {observeSandboxSubscription} from '../src/services/paddleSandboxLifecycle.js'
const id=(prefix,c)=>prefix+'_'+c.repeat(26)
const link={event_id:id('evt','a'),business_id:'11111111-1111-4111-8111-111111111111',attempt_id:'22222222-2222-4222-8222-222222222222',subscription_id:id('sub','b'),customer_id:id('ctm','c'),price_id:id('pri','d')}
const env={VERCEL:'1',VERCEL_ENV:'preview',PADDLE_ENVIRONMENT:'sandbox',SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_QA_BUSINESS_ID:link.business_id,PADDLE_API_KEY:'pdl_sdbx_apikey_synthetic',PADDLE_STARTER_PRICE_ID:link.price_id}
const nowMs=Date.parse('2026-12-22T12:00:00Z')
const period={starts_at:'2026-12-22T11:00:00Z',ends_at:'2027-01-22T11:00:00Z'}
const fixture=()=>({id:link.subscription_id,customer_id:link.customer_id,custom_data:{checkout_attempt_id:link.attempt_id},currency_code:'USD',collection_mode:'automatic',billing_cycle:{interval:'month',frequency:1},discount:null,status:'active',updated_at:'2026-12-22T11:00:00.123456Z',items:[{quantity:1,price:{id:link.price_id,unit_price:{currency_code:'USD',amount:'2900'},billing_cycle:{interval:'month',frequency:1},trial_period:null}}],current_billing_period:period,scheduled_change:null})

const config={...env,PADDLE_SANDBOX_LIFECYCLE_ENABLED:'true'}
const run=(overrides={})=>{
 const calls=[]
 const db={rpc:async(name,args)=>{calls.push(name);if(name==='lookup_sandbox_subscription_observation'){assert.deepEqual(args,{p_event_id:link.event_id});return {data:link}}
 assert.equal(name,'record_sandbox_subscription_observation');assert.equal(args.p_business_id,link.business_id);assert.equal(args.p_subscription_id,link.subscription_id);assert.equal(args.p_status,'active');assert.equal(args.p_provider_updated_at,fixture().updated_at);return {data:'recorded'}}}
 const result=observeSandboxSubscription({db,env:config,businessId:link.business_id,eventId:link.event_id,nowMs,reauthorize:async()=>{calls.push('auth');return true},fetchImpl:async()=>{calls.push('provider');return {ok:true,json:async()=>({data:fixture()})}},...overrides})
 return {result,calls}
}
test('only trusted lookup, provider GET, fresh owner check, then observation write',async()=>{
 const {result,calls}=run();assert.deepEqual(await result,{status:200,result:'recorded'});assert.deepEqual(calls,['lookup_sandbox_subscription_observation','provider','auth','record_sandbox_subscription_observation'])
})
test('deny disabled, foreign workspace and simulation before lookup',async()=>{
 for(const [override,status] of [[{env},404],[{businessId:'33333333-3333-4333-8333-333333333333'},404],[{eventId:id('ntfsimevt','a')},400]]){
  const {result,calls}=run(override);assert.equal((await result).status,status);assert.deepEqual(calls,[])
 }
})
test('unlinked event or foreign lookup never reaches provider',async()=>{
 for(const data of [null,{...link,business_id:'33333333-3333-4333-8333-333333333333'},{...link,event_id:id('evt','x')}]){
  const {result,calls}=run({db:{rpc:async(name)=>{assert.equal(name,'lookup_sandbox_subscription_observation');return {data}}}});assert.equal((await result).status,404);assert.deepEqual(calls,[])
 }
})
test('provider mismatch and revoked owner cannot write',async()=>{
 let r=run({fetchImpl:async()=>({ok:true,json:async()=>({data:{...fixture(),customer_id:id('ctm','x')}})})});assert.equal((await r.result).status,409);assert.deepEqual(r.calls,['lookup_sandbox_subscription_observation'])
 r=run({reauthorize:async()=>false});assert.equal((await r.result).status,403);assert.deepEqual(r.calls,['lookup_sandbox_subscription_observation','provider'])
})
test('duplicate and stale observations are no-op outcomes; conflicts fail closed',async()=>{
 for(const [data,status] of [['duplicate',200],['stale',200],['updated',200],['conflict',409],['unexpected',503]]){
  const {result}=run({db:{rpc:async(name)=>name==='lookup_sandbox_subscription_observation'?{data:link}:{data}}});assert.equal((await result).status,status)
 }
})
