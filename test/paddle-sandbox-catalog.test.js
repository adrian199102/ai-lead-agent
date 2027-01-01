import test from 'node:test'
import assert from 'node:assert/strict'
import { verifySandboxStarterCatalog as verify } from '../src/services/paddleSandboxCatalog.js'
const id = 'pri_' + 'a'.repeat(26)
const productId = 'pro_' + 'b'.repeat(26)
const env = { PADDLE_ENVIRONMENT:'sandbox', PADDLE_API_KEY:'pdl_sdbx_apikey_test_not_real', PADDLE_STARTER_PRICE_ID:id, VERCEL:'1', VERCEL_ENV:'preview' }
const data = {id,product_id:productId,status:'active',type:'standard',product:{id:productId,status:'active',tax_category:'saas'},unit_price:{currency_code:'USD',amount:'2900'},billing_cycle:{interval:'month',frequency:1},trial_period:null,quantity:{minimum:1,maximum:1},unit_price_overrides:[]}
const mock = updated => async () => ({ok:true,json:async()=>({data:updated})})
test('sandbox: validates exact configured price via read-only request',async()=>{
  const result=await verify({env,fetchImpl:async(url,options)=>{
    assert.equal(url,'https://sandbox-api.paddle.com/prices/'+id+'?include=product')
    assert.equal(options.method,'GET')
    assert.equal(options.headers.Authorization,'Bearer '+env.PADDLE_API_KEY)
    assert.equal(options.redirect,'error')
    return {ok:true,json:async()=>({data})}
  }})
  assert.deepEqual(result,{priceId:id,productId,currency:'USD',amountMinor:2900,interval:'month'})
})
test('sandbox: production, live key, malformed price or environment fail before I/O',async()=>{
  for(const patch of [{VERCEL_ENV:'production'},{PADDLE_ENVIRONMENT:'live'},{PADDLE_API_KEY:'pdl_live_apikey_test'},{PADDLE_STARTER_PRICE_ID:'../transactions'},{PADDLE_API_KEY:''}]){
    await assert.rejects(verify({env:{...env,...patch},fetchImpl:async()=>assert.fail('unexpected network call')}),/configuration unavailable/)
  }
})
test('sandbox: rejects catalog drift including quantity, extra trial, currency, interval or archive',async()=>{
  for(const patch of [{status:'archived'},{unit_price:{currency_code:'PHP',amount:'2900'}},{unit_price:{currency_code:'USD',amount:'3000'}},{billing_cycle:{interval:'year',frequency:1}},{trial_period:{interval:'day',frequency:14}},{quantity:{minimum:1,maximum:10}},{unit_price_overrides:[{}]},{product:{id:productId,status:'archived',tax_category:'saas'}},{id:'pri_'+'c'.repeat(26)}]){
    await assert.rejects(verify({env,fetchImpl:mock({...data,...patch})}),/catalog mismatch/)
  }
})
test('sandbox: redacts provider errors and rejects invalid body',async()=>{
  await assert.rejects(verify({env,fetchImpl:async()=>{throw new Error(env.PADDLE_API_KEY)}}),{message:'Paddle sandbox catalog unavailable'})
  await assert.rejects(verify({env,fetchImpl:async()=>({ok:false})}),{message:'Paddle sandbox catalog unavailable'})
  await assert.rejects(verify({env,fetchImpl:mock(null)}),/catalog mismatch/)
})
