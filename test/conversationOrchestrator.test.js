import test from 'node:test'
import assert from 'node:assert/strict'
import {orchestrateConversation} from '../src/services/conversationOrchestrator.js'
const input={widgetId:'widget',tokenHash:'a'.repeat(64),eventKey:'event-123',message:'Hello'}
test('completed and busy reservations never call model',async()=>{
 for(const status of ['completed','busy']){
 const result=await orchestrateConversation(input,{store:{reserve:async()=>({status,result:{reply:'saved'}})},agent:async()=>assert.fail('unexpected model call')})
 assert.deepEqual(result,status==='completed'?{reply:'saved'}:{status:'busy'})
 }
})
test('reserved turn loads context and commits model output',async()=>{
 const calls=[]
 const store={reserve:async()=>({status:'reserved',id:'r'}),context:async id=>{calls.push(id);return {history:[{message:'prior'}]}},commit:async(id,result)=>{calls.push(id);return result}}
 const result=await orchestrateConversation(input,{store,agent:async ctx=>{assert.equal(ctx.history[0].message,'prior');return {reply:'Hello'}}})
 assert.equal(result.reply,'Hello');assert.deepEqual(calls,['r','r'])
})
test('failure releases reservation',async()=>{
 let released=false
 await assert.rejects(orchestrateConversation(input,{store:{reserve:async()=>({status:'reserved',id:'r'}),context:async()=>{throw Error('failed')},release:async()=>{released=true}}}))
 assert.equal(released,true)
})
test('invalid message never reaches database',async()=>{
 await assert.rejects(orchestrateConversation({...input,message:' '},{store:{reserve:async()=>assert.fail('unexpected reservation')}}),TypeError)
})

test('advisory decision preserves authorized reply and uses tenant context',async()=>{
 let calls=0
 const store={reserve:async()=>({status:'reserved',id:'r'}),context:async()=>({state:{timeline:'three months'}}),authorizeModel:async()=>({allow:true}),commit:async(id,result)=>result}
 const result=await orchestrateConversation({...input,message:'PHP 50000'},{store,guardrailsEnabled:true,agent:async(ctx,{authorize})=>{calls++;await authorize(500);return {reply:'Thanks for sharing.',intent:'budget_update',budget:'PHP 50000',productive:true}}})
 assert.deepEqual(result.customerReadiness,{qualification:'constraints_recorded',readiness:'undetermined',reason:'no_explicit_readiness_signal'});assert.equal(calls,1);assert.equal(result.reply,'Thanks for sharing.');assert.deepEqual(result.salesDecision,{action:'review_requirements',reason:'constraints_recorded'})
})
test('denied model admission attaches defer without changing denial',async()=>{
 const store={reserve:async()=>({status:'reserved',id:'r'}),context:async()=>({}),authorizeModel:async()=>({allow:false,reason:'token_limit'}),commit:async(id,result)=>result}
 const result=await orchestrateConversation(input,{store,guardrailsEnabled:true,agent:async(ctx,{authorize})=>{await authorize(500);return {denied:true,guardrailReason:'token_limit'}}})
 assert.deepEqual(result.customerReadiness,{qualification:'unknown',readiness:'undetermined',reason:'turn_not_eligible'});assert.equal(result.denialReason,'token_limit');assert.deepEqual(result.salesDecision,{action:'defer',reason:'guardrail_denial'})
})
test('explicit handover attaches review decision without model or context',async()=>{
 const store={reserve:async()=>({status:'reserved',id:'r'}),authorizeHandover:async()=>({allow:false,reason:'human_review'}),commit:async(id,result)=>result}
 const result=await orchestrateConversation({...input,message:'Please connect me with a human.'},{store,guardrailsEnabled:true,agent:async()=>assert.fail('unexpected model')})
 assert.deepEqual(result.customerReadiness,{qualification:'unknown',readiness:'undetermined',reason:'turn_not_eligible'});assert.equal(result.denialReason,'human_review');assert.deepEqual(result.salesDecision,{action:'human_review',reason:'review_requested'})
})

test('explicit proceed interest is advisory and preserves reply with one model call',async()=>{
 let calls=0
 const store={reserve:async()=>({status:'reserved',id:'r'}),context:async()=>({state:{budget:'PHP 50000',timeline:'three months'}}),authorizeModel:async()=>({allow:true}),commit:async(id,result)=>result}
 const result=await orchestrateConversation({...input,message:"I'm ready to proceed."},{store,guardrailsEnabled:true,agent:async(ctx,{authorize})=>{calls++;await authorize(500);return {reply:'What would you like to discuss next?',productive:true}}})
 assert.equal(calls,1)
 assert.equal(result.reply,'What would you like to discuss next?')
 assert.deepEqual(result.customerReadiness,{qualification:'constraints_recorded',readiness:'expressed_interest',reason:'explicit_proceed_interest'})
})
