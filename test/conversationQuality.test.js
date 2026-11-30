import test from 'node:test'
import assert from 'node:assert/strict'
import {conversationAgent} from '../src/agents/conversationAgent.js'
import {afterAI} from '../src/services/conversationGuardrails.js'
const state={unproductive:2,failures:0}
const run=(message,output)=>conversationAgent({message},{assessQuality:true,client:{chat:{completions:{create:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify(output)}}],usage:{prompt_tokens:100,completion_tokens:20}})}}}})
const base={reply:'How can I help?',requiresHumanReview:false,budget:'$5000',timeline:'next month'}
test('unproductive extraction discarded',async()=>{
 const r=await run('asdfgh',{...base,productive:false})
 assert.equal(r.productive,false);assert.equal(r.budget,null);assert.equal(r.timeline,null);assert.equal(r.fallback,false)
 assert.equal(afterAI(state,r).reason,'no_progress')
})
test('productive response resets consecutive counter',async()=>{
 const r=await run('I do not know my budget',{...base,budget:null,timeline:null,productive:true})
 assert.equal(r.productive,true);assert.equal(afterAI(state,r).unproductive,0)
})
test('missing or invalid quality signal fails closed',async()=>{
 for(const productive of [undefined,'true',null]){
 const r=await run('Hello',{...base,productive})
 assert.equal(r.fallback,true);assert.equal(r.budget,null);assert.equal(r.usage.prompt_tokens,100)
 }
})
test('human review discards new extraction',async()=>{
 const r=await run('Please connect me to a person',{...base,productive:true,requiresHumanReview:true})
 assert.equal(r.budget,null);assert.equal(r.timeline,null);assert.equal(afterAI(state,r).reason,'human_review')
})
test('two consecutive model failures escalate',()=>{
 assert.equal(afterAI({unproductive:0,failures:1},{fallback:true}).reason,'model_failure')
})
