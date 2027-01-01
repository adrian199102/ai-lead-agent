import test from 'node:test'
import assert from 'node:assert/strict'
import { estimateTokenReservation } from '../src/services/tokenReservation.js'

const request=(content,model='gpt-6-luna')=>({model,max_completion_tokens:500,response_format:{type:'json_object'},messages:[{role:'system',content:'Answer only from approved business facts.'},{role:'user',content}]})
const bytes=r=>Buffer.byteLength(JSON.stringify(r),'utf8')+256+r.max_completion_tokens

test('supported models use real tokenizer and reserve completion and framing margin',async()=>{
 for(const model of ['gpt-6-luna','gpt-4.1-mini','gpt-4.1-mini-2025-04-14']){
  const r=request('CRM implementation and email marketing automation. '.repeat(30),model)
  const n=await estimateTokenReservation(r)
  assert.ok(Number.isSafeInteger(n))
  assert.ok(n>756)
  assert.ok(n<bytes(r))
 }
})
test('unknown models and tokenizer failures retain byte allowance',async()=>{
 const unknown=request('hello','future-model')
 assert.equal(await estimateTokenReservation(unknown,{getEncoder:()=>{throw Error('must not load')}}),bytes(unknown))
 const known=request('hello')
 for(const getEncoder of [async()=>{throw Error('unavailable')},async()=>({encode:()=>[]}),async()=>({encode:()=>{throw Error('encoding failed')}})]){
  assert.equal(await estimateTokenReservation(known,{getEncoder}),bytes(known))
 }
})
test('multilingual and special-token-looking input is counted locally',async()=>{
 const {Tiktoken}=await import('js-tiktoken/lite')
 const {default:ranks}=await import('js-tiktoken/ranks/o200k_base')
 const encoder=new Tiktoken(ranks)
 for(const content of ['日本語の質問です。'.repeat(30),'Magkano ang serbisyo? '.repeat(30),'😀🚀'.repeat(80),'<|endoftext|> <|im_start|> '.repeat(30)]){
  const r=request(content)
  const count=encoder.encode(JSON.stringify(r),[],[]).length
  const n=await estimateTokenReservation(r)
  assert.equal(n,Math.min(bytes(r),Math.ceil(count*1.25)+756))
  assert.ok(n>=count+500)
  assert.ok(n<bytes(r))
 }
})
