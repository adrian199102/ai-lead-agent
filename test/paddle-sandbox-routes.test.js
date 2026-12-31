import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {buildApp} from '../server.js'
const env={NODE_ENV:'test',VERCEL:'1',VERCEL_ENV:'preview',PADDLE_ENVIRONMENT:'sandbox',SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_WEBHOOK_ENABLED:'true',PADDLE_SANDBOX_WEBHOOK_SECRET:'synthetic-secret'}
test('sandbox checkout is off without opt-in and production billing is not available',async()=>{
 const db={auth:{getUser:()=>assert.fail('unexpected auth')}}
 const app=buildApp({db,env:{...env,VERCEL_ENV:'production'},paddleFetch:()=>assert.fail('unexpected provider')})
 try {
  for(const url of ['/v1/billing/sandbox/catalog','/v1/billing/sandbox/checkout','/v1/billing/sandbox/checkout/resume']){
   const res=await app.inject({method:'POST',url,payload:{business_id:'11111111-1111-4111-8111-111111111111'}})
   assert.equal(res.statusCode,404,res.body)
  }
 }finally{await app.close()}
})
test('webhook receives exact raw bytes and ignores client content without valid signature',async()=>{
 let calls=0
 const db={rpc:async(name)=>{assert.equal(name,'record_sandbox_billing_event');calls++;return {data:'recorded'}}}
 const app=buildApp({db,env})
 try{
  const raw=' { "event_id": "evt_'+'a'.repeat(26)+'", "event_type":"transaction.completed", "occurred_at":"2026-12-21T00:00:00Z","data":{"id":"txn_'+'b'.repeat(26)+'"} } '
  const ts=Math.floor(Date.now()/1000)
  const sig='ts='+ts+';h1='+createHmac('sha256',env.PADDLE_SANDBOX_WEBHOOK_SECRET).update(ts+':').update(raw).digest('hex')
  const opts={method:'POST',url:'/v1/billing/sandbox/webhook',headers:{'content-type':'application/json','paddle-signature':sig},payload:raw}
  assert.equal((await app.inject(opts)).statusCode,200)
  assert.equal((await app.inject({...opts,payload:raw.trim()})).statusCode,401)
  assert.equal(calls,1)
 }finally{await app.close()}
})

test('reconciliation route stays off by default and rejects wrong project',async()=>{
 const db={auth:{getUser:()=>assert.fail('unexpected auth')},rpc:()=>assert.fail('unexpected rpc')}
 for(const config of [env,{...env,PADDLE_SANDBOX_RECONCILIATION_ENABLED:'true',SUPABASE_URL:'https://sxtqlsbdhwppusilpfyg.supabase.co'}]){
  const app=buildApp({db,env:config,paddleFetch:()=>assert.fail('unexpected provider')})
  try{const res=await app.inject({method:'POST',url:'/v1/billing/sandbox/reconcile',payload:{business_id:'11111111-1111-4111-8111-111111111111',event_id:'evt_'+'a'.repeat(26)}});assert.equal(res.statusCode,404)}finally{await app.close()}
 }
})

test('sandbox checkout rejects disabled, wrong-project, unconfigured and non-QA requests before auth or provider access',async()=>{
 const qa='11111111-1111-4111-8111-111111111111'
 const foreign='22222222-2222-4222-8222-222222222222'
 const config={...env,SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_CHECKOUT_ENABLED:'true',PADDLE_SANDBOX_QA_BUSINESS_ID:qa}
 for(const [candidate,business_id] of [[{...config,PADDLE_SANDBOX_CHECKOUT_ENABLED:'false'},qa],[{...config,SUPABASE_URL:'https://sxtqlsbdhwppusilpfyg.supabase.co'},qa],[{...config,PADDLE_SANDBOX_QA_BUSINESS_ID:undefined},qa],[config,foreign],[{...config,VERCEL_ENV:'production'},qa],[{...config,PADDLE_ENVIRONMENT:'production'},qa]]){
  const app=buildApp({db:{auth:{getUser:()=>assert.fail('unexpected auth')},rpc:()=>assert.fail('unexpected rpc')},env:candidate,paddleFetch:()=>assert.fail('unexpected provider')})
  try{for(const url of ['/v1/billing/sandbox/checkout','/v1/billing/sandbox/checkout/resume']){const res=await app.inject({method:'POST',url,payload:{business_id}});assert.equal(res.statusCode,404,res.body)}}finally{await app.close()}
 }
})

test('allowlisted sandbox checkout still requires authentication',async()=>{
 const qa='11111111-1111-4111-8111-111111111111'
 const app=buildApp({db:{auth:{getUser:()=>assert.fail('unexpected auth')},rpc:()=>assert.fail('unexpected rpc')},env:{...env,SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_CHECKOUT_ENABLED:'true',PADDLE_SANDBOX_QA_BUSINESS_ID:qa},paddleFetch:()=>assert.fail('unexpected provider')})
 try{for(const url of ['/v1/billing/sandbox/checkout','/v1/billing/sandbox/checkout/resume']){const res=await app.inject({method:'POST',url,payload:{business_id:qa}});assert.equal(res.statusCode,401,res.body)}}finally{await app.close()}
})

test('reconciliation requires exact QA allowlist and rejects missing or foreign workspace before auth or provider access',async()=>{
 const qa='11111111-1111-4111-8111-111111111111'
 const foreign='22222222-2222-4222-8222-222222222222'
 const config={...env,SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_RECONCILIATION_ENABLED:'true',PADDLE_SANDBOX_QA_BUSINESS_ID:qa}
 for(const [candidate,business_id] of [[{...config,PADDLE_SANDBOX_QA_BUSINESS_ID:undefined},qa],[config,foreign],[{...config,VERCEL_ENV:'production'},qa],[{...config,PADDLE_ENVIRONMENT:'production'},qa]]){
  const app=buildApp({db:{auth:{getUser:()=>assert.fail('unexpected auth')},rpc:()=>assert.fail('unexpected rpc')},env:candidate,paddleFetch:()=>assert.fail('unexpected provider')})
  try{const res=await app.inject({method:'POST',url:'/v1/billing/sandbox/reconcile',payload:{business_id,event_id:'evt_'+'a'.repeat(26)}});assert.equal(res.statusCode,404,res.body)}finally{await app.close()}
 }
 const app=buildApp({db:{auth:{getUser:()=>assert.fail('unexpected auth')},rpc:()=>assert.fail('unexpected rpc')},env:config,paddleFetch:()=>assert.fail('unexpected provider')})
 try{const res=await app.inject({method:'POST',url:'/v1/billing/sandbox/reconcile',payload:{business_id:qa,event_id:'evt_'+'a'.repeat(26)}});assert.equal(res.statusCode,401,res.body)}finally{await app.close()}
})

test('subscription observation stays QA-only, opt-in and authenticated',async()=>{
 const qa='11111111-1111-4111-8111-111111111111'
 const foreign='22222222-2222-4222-8222-222222222222'
 const config={...env,SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_LIFECYCLE_ENABLED:'true',PADDLE_SANDBOX_QA_BUSINESS_ID:qa}
 for(const [candidate,business_id,status] of [[{...config,PADDLE_SANDBOX_LIFECYCLE_ENABLED:'false'},qa,404],[{...config,PADDLE_SANDBOX_QA_BUSINESS_ID:undefined},qa,404],[config,foreign,404],[{...config,VERCEL_ENV:'production'},qa,404],[{...config,PADDLE_ENVIRONMENT:'live'},qa,404],[{...config,SUPABASE_URL:'https://sxtqlsbdhwppusilpfyg.supabase.co'},qa,404],[config,qa,401]]){
  const app=buildApp({db:{auth:{getUser:()=>assert.fail('unexpected auth')},rpc:()=>assert.fail('unexpected rpc')},env:candidate,paddleFetch:()=>assert.fail('unexpected provider')})
  try{const res=await app.inject({method:'POST',url:'/v1/billing/sandbox/subscription/observe',payload:{business_id,event_id:'evt_'+'a'.repeat(26)}});assert.equal(res.statusCode,status,res.body)}finally{await app.close()}
 }
})

test('signed webhook rejects missing or foreign database and disabled Preview configurations before RPC',async()=>{
 const raw=JSON.stringify({event_id:'evt_'+'a'.repeat(26),event_type:'transaction.completed',occurred_at:'2026-12-21T00:00:00Z',data:{id:'txn_'+'b'.repeat(26)}})
 const ts=Math.floor(Date.now()/1000)
 const sig='ts='+ts+';h1='+createHmac('sha256',env.PADDLE_SANDBOX_WEBHOOK_SECRET).update(ts+':').update(raw).digest('hex')
 for(const patch of [{SUPABASE_URL:undefined},{SUPABASE_URL:'https://other-project.supabase.co'},{VERCEL_ENV:'production'},{PADDLE_ENVIRONMENT:'live'},{PADDLE_SANDBOX_WEBHOOK_ENABLED:'false'}]){
  let calls=0
  const app=buildApp({db:{rpc:async()=>{calls++;return {data:'recorded'}}},env:{...env,...patch}})
  try{
   const res=await app.inject({method:'POST',url:'/v1/billing/sandbox/webhook',headers:{'content-type':'application/json','paddle-signature':sig},payload:raw})
   assert.equal(res.statusCode,404)
   assert.equal(calls,0)
  }finally{await app.close()}
 }
})
