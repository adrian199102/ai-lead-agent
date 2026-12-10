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

test('Part 10 summary and objection guidance remains advisory',()=>{
 assert.match(salesResponseObjective('Please summarize my requirements.'),/customer-stated goals/)
 assert.match(salesResponseObjective("I'm concerned about the cost."),/approved facts/)
 assert.equal(salesResponseObjective("I'm not concerned about the cost."),null)
 assert.equal(salesResponseObjective('He said I am concerned about the cost.'),null)
})
test('Part 10 denial does not dispatch a model',async()=>{
 let calls=0
 const result=await conversationAgent({message:"I'm concerned about the cost."},{client:{chat:{completions:{create:async()=>{calls++;throw Error('unexpected dispatch')}}}},assessQuality:true,authorize:async()=>({allow:false,reason:'token_limit'})})
 assert.equal(result.denied,true)
 assert.equal(calls,0)
})

test('focused readiness guidance avoids competing next actions',()=>{
 const objective=salesResponseObjective("I'm ready to proceed.",{budget:'PHP 50,000',timeline:'three months'})
 assert.match(objective,/exactly one next step/)
 assert.match(objective,/at most one question/)
 assert.match(objective,/do not list alternatives/)
 assert.match(objective,/Do not imply purchase consent/)
})
test('actionable summary objective reaches single authorized model call',async()=>{
 let calls=0,reservations=0
 const result=await conversationAgent({message:'Can you summarize my requirements?',state:{budget:'PHP 50,000',timeline:'three months'}},{assessQuality:true,authorize:async n=>{reservations++;assert.ok(n>0);return {allow:true}},client:{chat:{completions:{create:async request=>{
 calls++
 const prompt=request.messages[0].content
 for(const label of ['Confirmed requirements','Outstanding requirements','Suggested next step','do not invent facts','do not invent facts or ask another question']) assert.ok(prompt.includes(label))
 return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({reply:'Confirmed requirements: PHP 50,000. Outstanding requirements: scope. Suggested next step: review scope.',intent:'summary',budget:null,timeline:null,requiresHumanReview:false,productive:true})}}]}
 }}}}})
 assert.equal(result.fallback,false)
 assert.equal(calls,1)
 assert.equal(reservations,1)
})
