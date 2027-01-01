import test from 'node:test'
import assert from 'node:assert/strict'
import {resumeSandboxCheckout} from '../src/services/paddleSandboxCheckout.js'
const b='11111111-1111-4111-8111-111111111111',u='22222222-2222-4222-8222-222222222222',s='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444'
const priceId='pri_'+'a'.repeat(26),productId='pro_'+'b'.repeat(26),transactionId='txn_'+'c'.repeat(26)
const env={VERCEL:'1',VERCEL_ENV:'preview',SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_ENVIRONMENT:'sandbox',PADDLE_API_KEY:'pdl_sdbx_apikey_synthetic',PADDLE_SANDBOX_CHECKOUT_ENABLED:'true',PADDLE_SANDBOX_QA_BUSINESS_ID:b,PADDLE_STARTER_PRICE_ID:priceId}
const auth={status:200,user:{id:u,email_confirmed_at:'2026-12-22T00:00:00Z'},sessionId:s}
const row={id,business_id:b,owner_user_id:u,price_id:priceId,transaction_id:transactionId}
const txn={id:transactionId,status:'draft',collection_mode:'automatic',currency_code:'USD',custom_data:{checkout_attempt_id:id},subscription_id:null,discount_id:null,payments:[],items:[{price:{id:priceId},quantity:1}]}
const catalog={id:priceId,status:'active',type:'standard',product_id:productId,product:{id:productId,status:'active',tax_category:'saas'},unit_price:{currency_code:'USD',amount:'2900'},billing_cycle:{interval:'month',frequency:1},trial_period:null,quantity:{minimum:1,maximum:1},unit_price_overrides:[]}
function fixture({first=row,second=row,transaction=txn}={}){
 let calls=0,reads=0
 return {db:{rpc:async(name,args)=>{assert.equal(name,'lookup_sandbox_checkout_resume');assert.deepEqual(args,{p_business_id:b,p_user_id:u,p_session_id:s});return {data:++calls===1?first:second}}},fetchImpl:async(url,opts)=>{assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');reads++;if(url==='https://sandbox-api.paddle.com/prices/'+priceId+'?include=product')return {ok:true,json:async()=>({data:catalog})};assert.equal(url,'https://sandbox-api.paddle.com/transactions/'+transactionId);return {ok:true,json:async()=>({data:transaction})}},counts:()=>({calls,reads})}
}
test('resume returns existing unpaid transaction and uses GET only',async()=>{
 for(const status of ['draft','ready']){const f=fixture({transaction:{...txn,status}});assert.deepEqual(await resumeSandboxCheckout({...f,env,auth,businessId:b}),{status:200,transactionId});assert.deepEqual(f.counts(),{calls:2,reads:2})}
})
test('resume rejects wrong environment and workspace without touching DB or provider',async()=>{
 for(const config of [{...env,VERCEL_ENV:'production'},{...env,SUPABASE_URL:'https://sxtqlsbdhwppusilpfyg.supabase.co'},{...env,PADDLE_SANDBOX_CHECKOUT_ENABLED:'false'},{...env,PADDLE_SANDBOX_QA_BUSINESS_ID:u}]){const f=fixture();assert.equal((await resumeSandboxCheckout({...f,env:config,auth,businessId:b})).status,404);assert.deepEqual(f.counts(),{calls:0,reads:0})}
})
test('resume rejects missing or foreign binding before provider GET',async()=>{
 for(const first of [null,{...row,owner_user_id:s},{...row,business_id:s},{...row,transaction_id:null}]){const f=fixture({first});assert.equal((await resumeSandboxCheckout({...f,env,auth,businessId:b})).status,409);assert.equal(f.counts().reads,0)}
})
test('resume refuses terminal, paid, inconsistent, or modified provider transaction',async()=>{
 for(const transaction of [{...txn,status:'completed'},{...txn,status:'paid'},{...txn,status:'canceled'},{...txn,payments:[{status:'captured'}]},{...txn,custom_data:{}},{...txn,items:[{price:{id:priceId},quantity:2}]},{...txn,subscription_id:'sub_'+'a'.repeat(26)}]){const f=fixture({transaction});assert.equal((await resumeSandboxCheckout({...f,env,auth,businessId:b})).status,409);assert.equal(f.counts().calls,1)}
})
test('resume fails closed when owner or session no longer authorized after provider lookup',async()=>{
 const f=fixture({second:null});assert.equal((await resumeSandboxCheckout({...f,env,auth,businessId:b})).status,409);assert.deepEqual(f.counts(),{calls:2,reads:2})
})
