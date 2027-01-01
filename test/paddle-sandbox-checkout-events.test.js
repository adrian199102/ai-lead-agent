import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {startSandboxCheckout} from '../src/services/paddleSandboxCheckout.js'
import {receiveSandboxEvent} from '../src/services/paddleSandboxEvents.js'
const price='pri_'+'a'.repeat(26),product='pro_'+'b'.repeat(26),txn='txn_'+'c'.repeat(26),event='evt_'+'d'.repeat(26)
const business='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222',session='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444'
const env={VERCEL:'1',VERCEL_ENV:'preview',PADDLE_ENVIRONMENT:'sandbox',PADDLE_API_KEY:'pdl_sdbx_apikey_fake',PADDLE_STARTER_PRICE_ID:price,PADDLE_SANDBOX_CHECKOUT_ENABLED:'true',SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_WEBHOOK_ENABLED:'true',PADDLE_SANDBOX_WEBHOOK_SECRET:'synthetic-secret'}
const auth={status:200,user:{id:user},sessionId:session}
const catalog={id:price,product_id:product,status:'active',type:'standard',product:{id:product,status:'active',tax_category:'saas'},unit_price:{currency_code:'USD',amount:'2900'},billing_cycle:{interval:'month',frequency:1},trial_period:null,quantity:{minimum:1,maximum:1},unit_price_overrides:[]}
const provider={id:txn,status:'draft',collection_mode:'automatic',currency_code:'USD',custom_data:{checkout_attempt_id:id},customer_id:null,subscription_id:null,discount_id:null,items:[{price:{id:price},quantity:1}]}
const ok=data=>({ok:true,json:async()=>({data})})
function setup({attempt={status:'reserved',id},transaction=provider,bind=true,postError=false}={}){
 const calls=[]
 return {calls,db:{rpc:async(name,args)=>{
  calls.push(name)
  if(name==='begin_sandbox_checkout'){assert.deepEqual(args,{p_business_id:business,p_user_id:user,p_session_id:session,p_price_id:price});return {data:attempt}}
  assert.equal(name,'bind_sandbox_checkout');assert.deepEqual(args,{p_attempt_id:id,p_transaction_id:txn,p_user_id:user,p_session_id:session});return {data:bind}
 }},fetchImpl:async(url,opts)=>{
  if(opts.method==='GET'){calls.push('GET');return ok(catalog)}
  calls.push('POST');assert.equal(url,'https://sandbox-api.paddle.com/transactions');assert.equal(opts.redirect,'error')
  assert.deepEqual(JSON.parse(opts.body),{items:[{price_id:price,quantity:1}],collection_mode:'automatic',custom_data:{checkout_attempt_id:id}})
  if(postError)throw Error(env.PADDLE_API_KEY)
  return ok(transaction)
 }}
}
test('checkout reserves first and binds server-created sandbox transaction',async()=>{
 const s=setup();const result=await startSandboxCheckout({...s,env,auth,businessId:business})
 assert.deepEqual(result,{status:201,transactionId:txn});assert.deepEqual(s.calls,['GET','begin_sandbox_checkout','POST','bind_sandbox_checkout'])
})
test('checkout disabled and production never reach DB or provider',async()=>{
 for(const patch of [{VERCEL_ENV:'production'},{PADDLE_ENVIRONMENT:'live'},{PADDLE_SANDBOX_CHECKOUT_ENABLED:'false'},{VERCEL:undefined}]){
  const s=setup();assert.equal((await startSandboxCheckout({...s,env:{...env,...patch},auth,businessId:business})).status,404);assert.equal(s.calls.length,0)
 }
})
test('denied and duplicate reservations never create second transaction',async()=>{
 for(const [status,code] of [['pending',409],['forbidden',403],['unauthorized',401]]){
  const s=setup({attempt:{status}});assert.equal((await startSandboxCheckout({...s,env,auth,businessId:business})).status,code);assert.deepEqual(s.calls,['GET','begin_sandbox_checkout'])
 }
})
test('checkout fails closed on provider mismatch, ambiguous POST, or bind failure',async()=>{
 for(const options of [{transaction:{...provider,items:[{price:{id:price},quantity:2}]}},{transaction:{...provider,subscription_id:'sub_'+'e'.repeat(26)}},{transaction:{...provider,custom_data:{checkout_attempt_id:business}}},{postError:true},{bind:false}]){
  const s=setup(options);const result=await startSandboxCheckout({...s,env,auth,businessId:business});assert.equal(result.status,503);assert.equal(result.transactionId,undefined);assert.equal(JSON.stringify(result).includes(env.PADDLE_API_KEY),false);assert.equal(s.calls.filter(c=>c==='POST').length,1)
 }
})
const ts=1797822000,nowMs=ts*1000
const payload={event_id:event,event_type:'transaction.completed',occurred_at:'2026-12-21T00:00:00.000000Z',data:{id:txn,private_email:'private@example.invalid'}}
const sign=buf=>'ts='+ts+';h1='+createHmac('sha256',env.PADDLE_SANDBOX_WEBHOOK_SECRET).update(ts+':').update(buf).digest('hex')
test('signed event records only a minimal provider reference, duplicate returns OK',async()=>{
 const rawBody=Buffer.from(JSON.stringify(payload));let calls=0
 const db={rpc:async(name,args)=>{assert.equal(name,'record_sandbox_billing_event');assert.deepEqual(args,{p_event_id:event,p_event_type:'transaction.completed',p_occurred_at:payload.occurred_at,p_object_id:txn});return {data:++calls===1?'recorded':'duplicate'}}}
 for(let i=0;i<2;i++) assert.equal((await receiveSandboxEvent({db,env,rawBody,signature:sign(rawBody),nowMs})).status,200)
 assert.equal(calls,2)
})
test('disabled, invalid signature, stale event, malformed event never write',async()=>{
 const rawBody=Buffer.from(JSON.stringify(payload)),db={rpc:async()=>assert.fail('unexpected write')};const opts={db,env,rawBody,signature:sign(rawBody),nowMs}
 assert.equal((await receiveSandboxEvent({...opts,env:{...env,VERCEL_ENV:'production'}})).status,404)
 assert.equal((await receiveSandboxEvent({...opts,signature:'invalid'})).status,401)
 assert.equal((await receiveSandboxEvent({...opts,nowMs:nowMs+6000})).status,401)
 const bad=Buffer.from(JSON.stringify({...payload,data:{id:'incorrect'}}))
 assert.equal((await receiveSandboxEvent({...opts,rawBody:bad,signature:sign(bad)})).status,400)
})
test('webhook DB conflict or error rejects delivery for reconciliation',async()=>{
 const rawBody=Buffer.from(JSON.stringify(payload));for(const result of [{data:'conflict'},{error:{message:'secret'}}]){
  assert.deepEqual(await receiveSandboxEvent({db:{rpc:async()=>result},env,rawBody,signature:sign(rawBody),nowMs}),{status:503})
 }
})

test('valid signatures cannot admit billing events outside the exact development Preview',async()=>{
 const rawBody=Buffer.from(JSON.stringify(payload));let calls=0
 const db={rpc:async()=>{calls++;return {data:'recorded'}}}
 const opts={db,rawBody,signature:sign(rawBody),nowMs}
 for(const patch of [
  {SUPABASE_URL:undefined},{SUPABASE_URL:''},{SUPABASE_URL:'https://other-project.supabase.co'},
  {SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co.example.invalid'},
  {SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co/'},
  {VERCEL_ENV:'production'},{VERCEL:undefined},{PADDLE_ENVIRONMENT:'live'},
  {PADDLE_SANDBOX_WEBHOOK_ENABLED:undefined},{PADDLE_SANDBOX_WEBHOOK_ENABLED:'false'},
  {PADDLE_SANDBOX_WEBHOOK_SECRET:undefined}
 ]){
  assert.deepEqual(await receiveSandboxEvent({...opts,env:{...env,...patch}}),{status:404})
 }
 assert.equal(calls,0)
 assert.equal((await receiveSandboxEvent({...opts,env})).status,200)
 assert.equal(calls,1)
})
