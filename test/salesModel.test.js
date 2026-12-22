import test from 'node:test'
import assert from 'node:assert/strict'
import { conversationAgent } from '../src/agents/conversationAgent.js'
import { qualificationAgent } from '../src/agents/qualificationAgent.js'
import { orchestrateConversation } from '../src/services/conversationOrchestrator.js'
import { createConversationStore } from '../src/services/conversationStore.js'

function provider(calls) {
  return {chat:{completions:{async create(request,options) {
    calls.push({request,options})
    const content=JSON.stringify({reply:'Which service?',intent:'discovery',budget:null,timeline:'July',requiresHumanReview:false})
    return {choices:[{finish_reason:'stop',message:{content}}],usage:{prompt_tokens:100,completion_tokens:25,total_tokens:125}}
  }}}}
}

test('ICE and extraction use the same single-call Luna configuration',async()=>{
  const calls=[],client=provider(calls)
  let admitted=0
  const result=await conversationAgent({message:'CRM in July'},{client,authorize:async n=>{
    admitted++
    assert.ok(n>500 && n<=7000)
    return {allow:true}
  }})
  assert.equal(admitted,1)
  assert.equal(result.fallback,false)
  assert.equal(result.usage.total_tokens,125)
  assert.equal(calls.length,1)
  assert.equal((await qualificationAgent('CRM in July',{client})).timeline,'July')
  assert.equal(calls.length,2)
  for (const {request,options} of calls) {
    assert.equal(request.model,'gpt-6-luna')
    assert.equal(request.reasoning_effort,'none')
    assert.equal(request.max_completion_tokens,500)
    assert.equal(request.response_format.type,'json_object')
    assert.equal(options.maxRetries,0)
  }
})

test('rejected reservations and explicit handovers make no provider call',async()=>{
  const calls=[],client=provider(calls)
  for(const reason of ['token_limit','turn_limit']){
    const result=await conversationAgent({message:'CRM'},{client,authorize:async()=>({allow:false,reason})})
    assert.equal(result.denied,true)
  }
  const result=await orchestrateConversation({widgetId:'qa',eventKey:'test-1234',tokenHash:'a'.repeat(64),message:'I want to speak to a human'},{
    guardrailsEnabled:true,agent:()=>assert.fail('agent invoked'),
    store:{reserve:async()=>({status:'reserved',id:'lease'}),authorizeHandover:async()=>({allow:false,reason:'human_review'}),commit:async(_,r)=>r}
  })
  assert.equal(result.denialReason,'human_review')
  assert.equal(calls.length,0)
})

test('store records the migrated model for admitted turns only',async()=>{
  const store=createConversationStore({rpc:async(name,args)=>({data:name==='reserve_conversation_turn'?{status:'reserved',id:'id'}:args})})
  for (const denialReason of [null,'turn_limit']) {
    await store.reserve({message:'CRM'})
    const saved=await store.commit('id',{reply:'Hello',denialReason})
    assert.equal(saved.p_model,denialReason?null:'gpt-6-luna')
  }
})
