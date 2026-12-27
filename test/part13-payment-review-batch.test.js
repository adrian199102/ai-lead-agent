import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewSandboxPaymentBatch,paymentReviewEnabled} from '../src/services/paddleSandboxPaymentReview.js'
const businessId='11111111-1111-4111-8111-111111111111'
const env={VERCEL:'1',VERCEL_ENV:'preview',PADDLE_ENVIRONMENT:'sandbox',SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_PAYMENT_REVIEW_ENABLED:'true',PADDLE_SANDBOX_QA_BUSINESS_ID:businessId}
const args={env,businessId,eventId:'evt_'+'a'.repeat(26),operation:'renewal_and_adjustments',reauthorize:async()=>true}
test('QA review requires strict flag, Preview, exact development and QA workspace',async()=>{
 let calls=0
 const review=async()=>{calls++;return {status:200,result:'recorded'}}
 for(const changes of [{PADDLE_SANDBOX_PAYMENT_REVIEW_ENABLED:'false'},{VERCEL_ENV:'production'},{SUPABASE_URL:'https://other.invalid'},{PADDLE_ENVIRONMENT:'production'}]){
  assert.equal(paymentReviewEnabled({...env,...changes}),false)
  assert.equal((await reviewSandboxPaymentBatch({...args,env:{...env,...changes}},review)).status,404)
 }
 assert.equal((await reviewSandboxPaymentBatch({...args,businessId:'foreign'},review)).status,404)
 assert.equal((await reviewSandboxPaymentBatch({...args,eventId:'ntfsimevt_'+'a'.repeat(26)},review)).status,400)
 assert.equal((await reviewSandboxPaymentBatch({...args,operation:'unexpected'},review)).status,400)
 assert.equal(calls,0)
})
test('renewal precedes adjustments, explicit partial failure, never automatic retry',async()=>{
 const calls=[]
 const review=async({operation})=>{calls.push(operation);return operation==='renewal'?{status:200,result:'duplicate'}:{status:503,result:'unavailable'}}
 assert.deepEqual(await reviewSandboxPaymentBatch(args,review),{status:503,result:'partial'})
 assert.deepEqual(calls,['renewal','adjustments'])
})
test('failed renewal prevents adjustment, adjustment-only never runs renewal',async()=>{
 const calls=[]
 const review=async({operation})=>{calls.push(operation);return {status:409,result:'unverified'}}
 assert.equal((await reviewSandboxPaymentBatch(args,review)).result,'unverified')
 assert.deepEqual(calls,['renewal'])
 calls.length=0
 assert.equal((await reviewSandboxPaymentBatch({...args,operation:'adjustments'},review)).result,'unverified')
 assert.deepEqual(calls,['adjustments'])
})
test('both reviews succeed without granting access',async()=>{
 const calls=[]
 assert.deepEqual(await reviewSandboxPaymentBatch(args,async({operation})=>{calls.push(operation);return {status:200,result:'recorded'}}),{status:200,result:'reviewed'})
 assert.deepEqual(calls,['renewal','adjustments'])
})
