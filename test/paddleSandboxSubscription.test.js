import test from 'node:test'
import assert from 'node:assert/strict'
import {verifySandboxSubscriptionObservation} from '../src/services/paddleSandboxSubscription.js'
const id=(prefix,c)=>prefix+'_'+c.repeat(26)
const link={event_id:id('evt','a'),business_id:'11111111-1111-4111-8111-111111111111',attempt_id:'22222222-2222-4222-8222-222222222222',subscription_id:id('sub','b'),customer_id:id('ctm','c'),price_id:id('pri','d')}
const env={VERCEL:'1',VERCEL_ENV:'preview',PADDLE_ENVIRONMENT:'sandbox',SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_QA_BUSINESS_ID:link.business_id,PADDLE_API_KEY:'pdl_sdbx_apikey_synthetic',PADDLE_STARTER_PRICE_ID:link.price_id}
const nowMs=Date.parse('2026-12-22T12:00:00Z')
const period={starts_at:'2026-12-22T11:00:00Z',ends_at:'2027-01-22T11:00:00Z'}
const fixture=()=>({id:link.subscription_id,customer_id:link.customer_id,custom_data:{checkout_attempt_id:link.attempt_id},currency_code:'USD',collection_mode:'automatic',billing_cycle:{interval:'month',frequency:1},discount:null,status:'active',updated_at:'2026-12-22T11:00:00.123456Z',items:[{quantity:1,price:{id:link.price_id,unit_price:{currency_code:'USD',amount:'2900'},billing_cycle:{interval:'month',frequency:1},trial_period:null}}],current_billing_period:period,scheduled_change:null})
const run=(data,overrides={})=>verifySandboxSubscriptionObservation({env,link,nowMs,fetchImpl:async(url,options)=>{assert.equal(url,'https://sandbox-api.paddle.com/subscriptions/'+link.subscription_id);assert.equal(options.method,'GET');assert.equal(options.redirect,'error');return {ok:true,json:async()=>({data})}},...overrides})
test('observes active sandbox subscription, excludes provider private fields',async()=>{
 const s=fixture();s.management_urls={cancel:'not returned'};s.address_id='not returned'
 const result=await run(s);assert.equal(result.status,'verified_candidate');assert.equal(result.providerStatus,'active');assert.equal(result.periodEndsAt,period.ends_at);assert.equal(result.providerUpdatedAt,s.updated_at);assert.equal(result.management_urls,undefined);assert.equal(result.address_id,undefined)
})
test('preserves scheduled cancel separately from status; observes pause and cancellation without period',async()=>{
 const s=fixture();s.scheduled_change={action:'cancel',effective_at:period.ends_at};let r=await run(s);assert.equal(r.providerStatus,'active');assert.equal(r.scheduledAction,'cancel')
 for(const status of ['paused','canceled']){r=await run({...fixture(),status,current_billing_period:null});assert.equal(r.status,'verified_candidate');assert.equal(r.providerStatus,status);assert.equal(r.periodEndsAt,null)}
})
test('observes past due and renewed period without verifying money or granting access',async()=>{
 for(const status of ['past_due','trialing'])assert.equal((await run({...fixture(),status})).providerStatus,status)
 const r=await run({...fixture(),current_billing_period:{starts_at:'2027-01-22T11:00:00Z',ends_at:'2027-02-22T11:00:00Z'}});assert.equal(r.status,'verified_candidate');assert.equal(r.amountMinor,undefined)
})
test('rejects production, foreign workspace, simulation or missing linkage before provider I/O',async()=>{
 const noFetch=()=>assert.fail('provider called')
 for(const cfg of [{...env,VERCEL_ENV:'production'},{...env,SUPABASE_URL:'https://sxtqlsbdhwppusilpfyg.supabase.co'},{...env,PADDLE_SANDBOX_QA_BUSINESS_ID:undefined},{...env,PADDLE_ENVIRONMENT:'live'}])assert.equal((await run(fixture(),{env:cfg,fetchImpl:noFetch})).status,'unverified')
 for(const l of [{...link,business_id:'33333333-3333-4333-8333-333333333333'},{...link,event_id:id('ntfsimevt','a')},{...link,attempt_id:null}])assert.equal((await run(fixture(),{link:l,fetchImpl:noFetch})).status,'unverified')
})
test('rejects identity, plan, timestamp, period and schedule mismatches',async()=>{
 for(const patch of [{id:id('sub','x')},{customer_id:id('ctm','x')},{custom_data:{}},{discount:{}},{currency_code:'PHP'},{status:'unknown'},{updated_at:'2026-12-24T00:00:00Z'},{current_billing_period:null},{current_billing_period:{starts_at:period.ends_at,ends_at:period.starts_at}},{scheduled_change:{action:'unknown',effective_at:period.ends_at}},{items:[]}]){
  assert.equal((await run({...fixture(),...patch})).status,'unverified',JSON.stringify(patch))
 }
 const s=fixture();s.items[0].price.id=id('pri','x');assert.equal((await run(s)).status,'unverified')
})
test('provider failure fails closed',async()=>{
 assert.equal((await run(fixture(),{fetchImpl:async()=>({ok:false})})).status,'unverified')
 assert.equal((await run(fixture(),{fetchImpl:async()=>{throw Error('synthetic')}})).status,'unverified')
})
