import test from 'node:test'
import assert from 'node:assert/strict'
import {conversationAgent} from '../src/agents/conversationAgent.js'
import {orchestrateConversation} from '../src/services/conversationOrchestrator.js'
const input={widgetId:'widget',tokenHash:'a'.repeat(64),eventKey:'event-123',message:'Hello'}
test('denied authorization never dispatches model',async()=>{
 let calls=0
 const result=await conversationAgent({message:'Hello'},{authorize:async n=>{assert.ok(n>500);return {allow:false,reason:'token_limit'}},client:{chat:{completions:{create:async()=>{calls++}}}}})
 assert.equal(calls,0);assert.equal(result.denied,true);assert.equal(result.guardrailReason,'token_limit')
})
test('authorization precedes exact request dispatch',async()=>{
 const calls=[]
 let allowance
 const result=await conversationAgent({message:'Hello'},{authorize:async n=>{allowance=n;calls.push('authorize');return {allow:true}},client:{chat:{completions:{create:async request=>{calls.push('model');assert.equal(allowance,Buffer.byteLength(JSON.stringify(request),'utf8')+256+request.max_completion_tokens);return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({reply:'Hello',requiresHumanReview:false})}}],usage:{prompt_tokens:100,completion_tokens:10}}}}}}})
 assert.deepEqual(calls,['authorize','model']);assert.equal(result.fallback,false)
})
test('authorization error fails closed before dispatch',async()=>{
 let calls=0
 await assert.rejects(conversationAgent({message:'Hello'},{authorize:async()=>{throw Error('database unavailable')},client:{chat:{completions:{create:async()=>{calls++}}}}}),/database unavailable/)
 assert.equal(calls,0)
})
test('orchestrator persists verified denial and returns only database confirmation',async()=>{
 let released=0,committed=0
 const store={reserve:async()=>({status:'reserved',id:'r'}),context:async()=>({}),authorizeModel:async()=>({allow:false,reason:'token_limit'}),release:async()=>{released++},commit:async(id,result)=>{committed++;assert.equal(result.guarded,true);assert.equal(result.denialReason,'token_limit');return {reply:'Persisted handover'}}}
 const result=await orchestrateConversation(input,{store,guardrailsEnabled:true})
 assert.equal(result.reply,'Persisted handover');assert.equal(released,0);assert.equal(committed,1)
})
test('malformed model output retains reported usage',async()=>{
 const result=await conversationAgent({message:'Hello'},{client:{chat:{completions:{create:async()=>({choices:[{finish_reason:'stop',message:{content:'not json'}}],usage:{prompt_tokens:123,completion_tokens:12}})}}}})
 assert.equal(result.fallback,true);assert.equal(result.usage.prompt_tokens,123)
})
