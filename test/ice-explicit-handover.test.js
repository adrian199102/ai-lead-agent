import test from 'node:test'
import assert from 'node:assert/strict'
import { requestsHumanHandover, orchestrateConversation } from '../src/services/conversationOrchestrator.js'
for(const message of ['I would like to speak with a human representative.','Can I talk to a real person?','Please connect me with a sales representative.','I want to speak to an agent.']) test('explicit: '+message,()=>assert.equal(requestsHumanHandover(message),true))
for(const message of ["I don't need to speak to a human.",'Do you offer human resources software?','Can you summarize my requirements?']) test('not escalation: '+message,()=>assert.equal(requestsHumanHandover(message),false))
const input={widgetId:'widget',tokenHash:'a'.repeat(64),eventKey:'test-event',message:'I would like to speak with a human representative.'}
test('handover uses no model or context and returns persisted result',async()=>{
 const calls=[];const saved={iceStatus:'human_follow_up',requiresHumanReview:true}
 const store={reserve:async()=>({status:'reserved',id:'lease'}),authorizeHandover:async id=>{calls.push(id);return {allow:false,reason:'human_review'}},commit:async(id,result)=>{assert.equal(id,'lease');assert.equal(result.denialReason,'human_review');assert.equal(result.guarded,true);assert.equal(result.usage,undefined);return saved}}
 assert.deepEqual(await orchestrateConversation(input,{store,guardrailsEnabled:true,agent:async()=>assert.fail('model called')}),saved);assert.deepEqual(calls,['lease'])
})
test('failed persistence releases lease and never confirms handover',async()=>{
 let released=false;const store={reserve:async()=>({status:'reserved',id:'lease'}),authorizeHandover:async()=>({allow:false,reason:'human_review'}),commit:async()=>{throw new Error('persistence failed')},release:async()=>{released=true}}
 await assert.rejects(orchestrateConversation(input,{store,guardrailsEnabled:true,agent:async()=>assert.fail('model called')}),/persistence failed/);assert.equal(released,true)
})
test('completed replay does not authorize again',async()=>{
 const saved={iceStatus:'human_follow_up'};assert.deepEqual(await orchestrateConversation(input,{guardrailsEnabled:true,store:{reserve:async()=>({status:'completed',result:saved})}}),saved)
})
