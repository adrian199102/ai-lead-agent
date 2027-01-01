import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {createWebhookHandler} from '../supabase/functions/paddle-sandbox-webhook/handler.mjs'
const secret='pdl_ntfset_synthetic',ts=1797822000,clock=()=>ts*1000
const event={event_id:'evt_'+'a'.repeat(26),event_type:'transaction.completed',occurred_at:'2026-12-21T00:00:00.000000Z',data:{id:'txn_'+'b'.repeat(26),customer_email:'test@example.invalid'}}
const raw=' '+JSON.stringify(event)+' '
const sign=body=>'ts='+ts+';h1='+createHmac('sha256',secret).update(ts+':').update(body).digest('hex')
const req=(body=raw,signature=sign(body),type='application/json')=>new Request('https://example.invalid/webhook',{method:'POST',body,headers:{'content-type':type,'paddle-signature':signature}})
const noWrite=()=>assert.fail('unexpected DB write')
test('valid raw bytes store reference only, duplicate acknowledged',async()=>{
 let count=0
 const handler=createWebhookHandler({getSecret:()=>secret,clock,recordEvent:async args=>{
 assert.deepEqual(args,{p_event_id:event.event_id,p_event_type:event.event_type,p_occurred_at:event.occurred_at,p_object_id:event.data.id});return ++count===1?'recorded':'duplicate'
 }})
 assert.equal((await handler(req())).status,200)
 assert.equal((await handler(req())).status,200)
 assert.equal(count,2)
})
test('unsigned, tampered, future/stale and malformed signatures are rejected',async()=>{
 const handler=createWebhookHandler({getSecret:()=>secret,clock,recordEvent:noWrite})
 for(const request of [req(raw,''),req(raw.trim(),sign(raw)),req(raw,sign(raw).replace('ts='+ts,'ts='+(ts+60))),req(raw,'invalid'),req(raw,sign(raw)+';ts='+ts)])assert.equal((await handler(request)).status,401)
})
test('missing signing secret or wrong method fails closed',async()=>{
 const handler=createWebhookHandler({getSecret:()=>undefined,clock,recordEvent:noWrite})
 assert.equal((await handler(req())).status,503)
 assert.equal((await handler(new Request('https://example.invalid/webhook'))).status,405)
})
test('malformed signed JSON, oversized payload and wrong content type never write',async()=>{
 const handler=createWebhookHandler({getSecret:()=>secret,clock,recordEvent:noWrite})
 assert.equal((await handler(req('{'))).status,400)
 assert.equal((await handler(req('x'.repeat(1024*1024+1)))).status,413)
 assert.equal((await handler(req(raw,sign(raw),'text/plain'))).status,415)
 assert.equal((await handler(req(JSON.stringify({...event,data:{id:'bad'}})))).status,400)
})
test('valid unsupported event ignored, conflict or storage failure returns 503',async()=>{
 const ignored=JSON.stringify({...event,event_type:'customer.created'})
 assert.equal((await createWebhookHandler({getSecret:()=>secret,clock,recordEvent:noWrite})(req(ignored))).status,200)
 for(const result of ['conflict','unexpected'])assert.equal((await createWebhookHandler({getSecret:()=>secret,clock,recordEvent:async()=>result})(req())).status,503)
 assert.equal((await createWebhookHandler({getSecret:()=>secret,clock,recordEvent:async()=>{throw Error('private')}})(req())).status,503)
})

test('signed Paddle simulation uses separate inbox, never platform sink',async()=>{
 const simulated={...event,event_id:'ntfsimevt_'+'a'.repeat(26),notification_id:'ntfsimntf_'+'c'.repeat(26)}
 let count=0
 const handler=createWebhookHandler({getSecret:()=>secret,clock,recordEvent:noWrite,recordSimulationEvent:async args=>{
  assert.equal(args.p_event_id,simulated.event_id);assert.equal(args.p_object_id,event.data.id);return ++count===1?'recorded':'duplicate'
 }})
 const body=JSON.stringify(simulated)
 assert.equal((await handler(req(body))).status,200)
 assert.equal((await handler(req(body))).status,200)
 assert.equal((await handler(req(JSON.stringify({...simulated,notification_id:'ntf_'+'c'.repeat(26)})))).status,400)
 assert.equal((await handler(req(JSON.stringify({...simulated,event_id:event.event_id})))).status,400)
 assert.equal((await handler(req(body,'bad'))).status,401)
 assert.equal(count,2)
})
