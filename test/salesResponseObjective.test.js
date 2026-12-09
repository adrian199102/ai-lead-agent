import test from 'node:test'
import assert from 'node:assert/strict'
import {salesResponseObjective,conversationAgent} from '../src/agents/conversationAgent.js'
test('budget guidance asks only for missing timeline',()=>{
 assert.match(salesResponseObjective('My budget is PHP 50,000.'),/missing target start timeline/)
 assert.equal(salesResponseObjective('My budget is PHP 50,000.',{timeline:'three months'}),null)
})
test('explicit readiness offers next step without consent assumption',()=>{
 assert.match(salesResponseObjective("I'm ready to proceed.",{budget:'PHP 50,000',timeline:'three months'}),/ask permission/)
 assert.match(salesResponseObjective("I'm not ready to proceed yet."),/Respect hesitation/)
 for(const m of ['Am I ready to proceed?', 'If I am ready to proceed', 'He said I am ready to proceed.', 'What services do you offer?']) assert.equal(salesResponseObjective(m),null)
})
test('guarded objective is included before reservation and one model dispatch',async()=>{
 let calls=0, reservations=0
 const client={chat:{completions:{create:async request=>{
  calls++
  assert.match(request.messages[0].content,/Current sales objective.*Acknowledge explicit interest/)
  return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({reply:'Would you like a requirements summary?',intent:'question',budget:null,timeline:null,requiresHumanReview:false,productive:true})}}]}
 }}}}
 const result=await conversationAgent({message:"I'm ready to proceed."},{client,assessQuality:true,authorize:async n=>{reservations++;assert.ok(n>0);return {allow:true}}})
 assert.equal(result.fallback,false)
 assert.equal(calls,1)
 assert.equal(reservations,1)
})
