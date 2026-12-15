import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import { randomUUID, createHash } from 'node:crypto'
const root = new URL('../', import.meta.url)
const candidate = JSON.parse(await readFile(new URL('supabase/drafts/backend-session-integration.json',root),'utf8'))
const original = await readFile(new URL('server.js',root))
assert.equal(createHash('sha1').update('blob '+original.length+'\0').update(original).digest('hex'),candidate.baseServerBlob)
const temporary = new URL('.session-candidate-'+randomUUID()+'.mjs',root)
await writeFile(temporary,candidate.source,{flag:'wx'})
let buildApp
try { ({buildApp}=await import(temporary.href)) } finally { await unlink(temporary) }
const user='11111111-1111-4111-8111-111111111111'
const session='22222222-2222-4222-8222-222222222222'
const business='33333333-3333-4333-8333-333333333333'
const bearer='Bearer e30.'+Buffer.from(JSON.stringify({sub:user,session_id:session,exp:Math.floor(Date.now()/1000)+600})).toString('base64url')+'.mock'
const endpoints=[
 ['/v1/leads/qualify',{business_id:business,message:'QA'}],
 ['/v1/leads/qa-fresh',{business_id:business}],
 ['/v1/leads/'+session+'/messages/inbound',{business_id:business,message:'QA'}]
]
for(const [url,payload] of endpoints) {
 test(url+' denies revoked or unavailable sessions before tenant or AI access',async t=>{
  for(const [result,status] of [[{data:false},401],[{error:{message:'unavailable'}},503],[{data:null},503]]) {
   let lookups=0, downstream=0
   const db={auth:{getUser:async()=>({data:{user:{id:user}}})},rpc:async(name,args)=>{lookups++;assert.equal(name,'check_backend_active_session');assert.deepEqual(args,{p_user_id:user,p_session_id:session});return result},from:()=>{downstream++;throw Error('unexpected tenant lookup')}}
   const app=buildApp({db,env:{NODE_ENV:'development',INTERNAL_QA_ENABLED:'true'},extract:async()=>{downstream++;throw Error('unexpected AI')}})
   try {
    const res=await app.inject({method:'POST',url,payload,headers:{authorization:bearer,'idempotency-key':'session-test'}})
    assert.equal(res.statusCode,status,res.body);assert.equal(lookups,1);assert.equal(downstream,0)
   } finally {await app.close()}
  }
 })
 test(url+' active session still requires tenant authorization',async()=>{
  let lookups=0
  const db={auth:{getUser:async()=>({data:{user:{id:user}}})},rpc:async()=>({data:true}),from:table=>{assert.equal(table,'business_memberships');lookups++;return {select(){return this},eq(){return this},async maybeSingle(){return {data:{role:'viewer'}}}}}}
  const app=buildApp({db,env:{NODE_ENV:'development',INTERNAL_QA_ENABLED:'true'},extract:async()=>assert.fail('unexpected AI')})
  try {const res=await app.inject({method:'POST',url,payload,headers:{authorization:bearer,'idempotency-key':'session-test'}});assert.equal(res.statusCode,403,res.body);assert.equal(lookups,1)} finally {await app.close()}
 })
}
