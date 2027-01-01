import test from 'node:test'
import assert from 'node:assert/strict'
import {reportedUsageTokens,extractWithTrialReceipt,verifyReceipt} from '../src/services/trialUsageReceipt.js'
import {qualificationAgent} from '../src/agents/qualificationAgent.js'
import {createConversationStore} from '../src/services/conversationStore.js'
const details={businessId:'qa',operation:'qualify',eventKey:'one'}
test('valid provider counts only; malformed or inconsistent is unknown',()=>{
 assert.equal(reportedUsageTokens({prompt_tokens:20,completion_tokens:5,total_tokens:25}),25)
 for(const v of [null,{}, {prompt_tokens:'20',completion_tokens:5},{prompt_tokens:20,completion_tokens:5,total_tokens:30},{prompt_tokens:-1,completion_tokens:5},{prompt_tokens:0,completion_tokens:0}])assert.equal(reportedUsageTokens(v),null)
 assert.throws(()=>verifyReceipt('conflict'))
})
test('qualification usage captured even when parsing fails',async()=>{
 let value
 await assert.rejects(qualificationAgent('hello',{onUsage:v=>{value=v},client:{chat:{completions:{create:async()=>({usage:{prompt_tokens:2,completion_tokens:3},choices:[{finish_reason:'stop',message:{content:'bad JSON'}}]})}}}}))
 assert.equal(reportedUsageTokens(value),5)
})
test('scoped API records usage once, retains unknown on failure, no retry',async()=>{
 const calls=[]
 const db={rpc:async(name,args)=>{calls.push([name,args]);return {data:args.p_actual_tokens===null?'unknown':'within_reservation'}}}
 assert.deepEqual(await extractWithTrialReceipt(async(_m,{onUsage})=>{onUsage({prompt_tokens:4,completion_tokens:3});return {budget:null}},'hello',db,details),{budget:null})
 await assert.rejects(extractWithTrialReceipt(async()=>{throw Error('provider failure')},'hello',db,details),/provider failure/)
 assert.deepEqual(calls.map(x=>x[1].p_actual_tokens),[7,null])
})
test('ICE receipt precedes persistence; failed receipt prevents completion',async()=>{
 const calls=[]
 const db={rpc:async(name,args)=>{calls.push([name,args]);return {data:name==='reserve_guarded_conversation_turn'?{id:'lease',status:'reserved'}:name==='reserve_preview_trial_ice_model_attempt'?{allow:true}:name==='record_preview_trial_ice_usage'?'within_reservation':{ok:true}}}}
 const s=createConversationStore(db,{guardrailsEnabled:true,trialScope:'qa'})
 await s.reserve({widgetId:'w',tokenHash:'h',eventKey:'e',message:'hi'})
 await s.authorizeModel('lease',100)
 await s.commit('lease',{guarded:true,reply:'hello',usage:{prompt_tokens:10,completion_tokens:2}})
 assert.deepEqual(calls.map(x=>x[0]),['reserve_guarded_conversation_turn','reserve_preview_trial_ice_model_attempt','record_preview_trial_ice_usage','complete_guarded_ice_turn'])
 assert.equal(calls[2][1].p_actual_tokens,12)
 const bad=createConversationStore({rpc:async(name)=>({data:name==='reserve_guarded_conversation_turn'?{id:'lease',status:'reserved'}:name==='reserve_preview_trial_ice_model_attempt'?{allow:true}:'unlinked'})},{guardrailsEnabled:true,trialScope:'qa'})
 await bad.reserve({widgetId:'w',tokenHash:'h',eventKey:'e',message:'hi'})
 await bad.authorizeModel('lease',100)
 await assert.rejects(bad.commit('lease',{reply:'hello'}),/receipt unavailable/)
})
