import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {buildApp} from '../server.js'
const secret='s'.repeat(40)
const payload={widget_id:'dac936fd-f0d1-48df-bf57-d639351b5db5',token:'a'.repeat(64),event_key:'test-event-001',message:'Hello'}
const env={NODE_ENV:'test',INTELLIGENT_CONVERSATION_ENABLED:'true',ICE_GUARDRAILS_ENABLED:'true',CONVERSATION_INTERNAL_SECRET:secret}
const url='/v1/website-chat/conversation'
test('disabled engine and invalid secret never access database',async()=>{
 for(const [settings,header,status] of [[{...env,INTELLIGENT_CONVERSATION_ENABLED:'false'},secret,503],[env,'wrong',401]]){
 const app=buildApp({env:settings,db:{rpc:async()=>assert.fail('unexpected database access')}})
 try{const r=await app.inject({method:'POST',url,payload,headers:{'x-conversation-secret':header}});assert.equal(r.statusCode,status)}finally{await app.close()}
 }
})
test('completed turn replays without model or further RPC calls',async()=>{
 const calls=[]
 const app=buildApp({env,db:{rpc:async(name,args)=>{calls.push([name,args]);return {data:{status:'completed',result:{leadId:'lead',reply:'Saved reply',completeness:0,nextAction:'ask_budget'}}}}}})
 try{const r=await app.inject({method:'POST',url,payload,headers:{'x-conversation-secret':secret}})
 assert.equal(r.statusCode,200);assert.equal(r.json().result.out_reply,'Saved reply');assert.equal(calls.length,1);assert.equal(calls[0][0],'reserve_guarded_conversation_turn');assert.equal(calls[0][1].p_token_hash,createHash('sha256').update(payload.token).digest('hex'))
 }finally{await app.close()}
})
test('busy reservation returns retryable response',async()=>{
 const app=buildApp({env,db:{rpc:async()=>({data:{status:'busy'}})}})
 try{const r=await app.inject({method:'POST',url,payload,headers:{'x-conversation-secret':secret}});assert.equal(r.statusCode,429)}finally{await app.close()}
})

test('unguarded ICE configuration fails closed even with a valid internal secret',async()=>{
 for(const value of [undefined,'','false','TRUE','1',' true','true ']){
  let calls=0
  const app=buildApp({env:{...env,ICE_GUARDRAILS_ENABLED:value},db:{rpc:async()=>{calls++;return {data:{status:'busy'}}}}})
  try{
   const r=await app.inject({method:'POST',url,payload,headers:{'x-conversation-secret':secret}})
   assert.equal(r.statusCode,503)
   assert.deepEqual(r.json(),{error:'Chat unavailable'})
   assert.equal(calls,0)
  }finally{await app.close()}
 }
})
test('guarded HTTP explicit handover uses zero model/context RPCs and persists before responding',async()=>{
 const calls=[]
 const app=buildApp({env,db:{rpc:async(name,args)=>{
  calls.push(name)
  if(name==='reserve_guarded_conversation_turn')return {data:{status:'reserved',id:'lease'}}
  if(name==='authorize_ice_handover'){assert.equal(args.p_lease_id,'lease');return {data:{allow:false,reason:'human_review'}}}
  if(name==='complete_guarded_ice_turn'){
   assert.equal(args.p_lease_id,'lease')
   assert.equal(args.p_denial_reason,'human_review')
   assert.equal(args.p_model,null)
   assert.equal(args.p_input_tokens,null)
   assert.equal(args.p_output_tokens,null)
   return {data:{leadId:'lead',reply:'Persisted handover',completeness:0,nextAction:'human_follow_up'}}
  }
  assert.fail('unexpected RPC')
 }}})
 try{
  const r=await app.inject({method:'POST',url,payload:{...payload,message:'Can I talk to a real person?'},headers:{'x-conversation-secret':secret}})
  assert.equal(r.statusCode,200)
  assert.equal(r.json().result.out_reply,'Persisted handover')
  assert.deepEqual(calls,['reserve_guarded_conversation_turn','authorize_ice_handover','complete_guarded_ice_turn'])
 }finally{await app.close()}
})
