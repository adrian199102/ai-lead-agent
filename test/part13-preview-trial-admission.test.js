import test from 'node:test'
import assert from 'node:assert/strict'
import {trialAdmissionScope,matchesTrialScope} from '../src/services/trialAdmission.js'
import {reserveApiExtraction} from '../src/services/apiExtractionAdmission.js'
import {createConversationStore} from '../src/services/conversationStore.js'
import {qualificationMessages,estimateQualificationReservation,qualificationAgent} from '../src/agents/qualificationAgent.js'
const qa='b0000000-0000-0000-0000-000000000011'
const other='b0000000-0000-0000-0000-000000000012'
const env={BILLING_TRIAL_ADMISSION_ENABLED:'true',VERCEL:'1',VERCEL_ENV:'preview',SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',ICE_GUARDRAILS_ENABLED:'true',BILLING_TRIAL_ADMISSION_QA_BUSINESS_ID:qa}
test('flag off preserves old operation; invalid opt-in fails closed',()=>{
 assert.equal(trialAdmissionScope({}),null)
 assert.equal(trialAdmissionScope({...env,BILLING_TRIAL_ADMISSION_ENABLED:'false'}),null)
 assert.equal(trialAdmissionScope(env),qa)
 for(const overrides of [{VERCEL_ENV:'production'},{VERCEL:'0'},{SUPABASE_URL:'https://other.supabase.co'},{ICE_GUARDRAILS_ENABLED:'false'},{BILLING_TRIAL_ADMISSION_QA_BUSINESS_ID:''},{PADDLE_SANDBOX_QA_BUSINESS_ID:qa},{BILLING_TRIAL_ADMISSION_ENABLED:'TRUE'}]) assert.throws(()=>trialAdmissionScope({...env,...overrides}))
 assert(matchesTrialScope(qa,qa.toUpperCase()))
 assert(!matchesTrialScope(qa,other))
})
test('API only applies trial RPC to matching business; no fallback on error',async()=>{
 const calls=[]
 const db={rpc:async(name,args)=>{calls.push({name,args});return {data:'reserved'}}}
 const options={businessId:qa,userId:'u',sessionId:'s',operation:'qualify',eventKey:'one',payloadHash:'hash',trialScope:qa,tokens:1200}
 assert.equal((await reserveApiExtraction(db,options)).admitted,true)
 assert.equal(calls[0].name,'reserve_trial_api_extraction')
 assert.equal(calls[0].args.p_tokens,1200)
 assert.equal((await reserveApiExtraction(db,{...options,businessId:other})).admitted,true)
 assert.equal(calls[1].name,'reserve_api_extraction')
 assert(!('p_tokens' in calls[1].args))
 assert.equal((await reserveApiExtraction(db,{...options,tokens:7001})).status,503)
 assert.equal(calls.length,2)
 assert.equal((await reserveApiExtraction({rpc:async(name)=>{assert.equal(name,'reserve_trial_api_extraction');return {error:{code:'P0001'}}}},options)).status,503)
})
test('ICE uses lease-scoped RPC only with trial opt-in',async()=>{
 const calls=[]
 const db={rpc:async(name,args)=>{calls.push({name,args});return {data:name==='reserve_guarded_conversation_turn'?{status:'reserved',id:'lease'}:{allow:true}}}}
 assert.throws(()=>createConversationStore(db,{trialScope:qa}))
 for(const trialScope of [null,qa]){
  const store=createConversationStore(db,{guardrailsEnabled:true,trialScope})
  await store.reserve({widgetId:'widget',tokenHash:'hash',eventKey:'key',message:'hello'})
  await store.authorizeModel('lease',1000)
 }
 assert.equal(calls[1].name,'reserve_ice_model_attempt')
 assert.equal(calls[3].name,'reserve_preview_trial_ice_model_attempt')
 assert.deepEqual(calls[3].args,{p_lease_id:'lease',p_tokens:1000,p_qa_business_id:qa})
})
test('estimator uses exact prompt and full output allowance',async()=>{
 let sent
 await qualificationAgent('Hello',{client:{chat:{completions:{create:async(args)=>{sent=args;return {choices:[{finish_reason:'stop',message:{content:'{"budget":null,"timeline":null}'}}]}}}}}})
 assert.deepEqual(sent.messages,qualificationMessages('Hello'))
 assert(estimateQualificationReservation('Hello')>sent.max_completion_tokens)
 assert(estimateQualificationReservation('😀'.repeat(2000))>7000)
})
