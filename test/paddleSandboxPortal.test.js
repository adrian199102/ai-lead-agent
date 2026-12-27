import test from 'node:test'
import assert from 'node:assert/strict'
import {createSandboxPortal,validSandboxPortalUrl} from '../src/services/paddleSandboxPortal.js'
const id='b0000000-0000-0000-0000-000000000001', user='a0000000-0000-0000-0000-000000000001', session='c0000000-0000-0000-0000-000000000001'
const link={business_id:id,customer_id:'ctm_'+'a'.repeat(26),subscription_id:'sub_'+'b'.repeat(26)}
const url='https://sandbox-customer-portal.paddle.com/cpl_'+'c'.repeat(26)+'?action=overview&token=synthetic'
function fixture(){
 const calls=[],rpc=[]
 const env={VERCEL:'1',VERCEL_ENV:'preview',PADDLE_ENVIRONMENT:'sandbox',SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_PORTAL_ENABLED:'true',PADDLE_SANDBOX_QA_BUSINESS_ID:id,PADDLE_API_KEY:'pdl_sdbx_apikey_mock-not-a-key'}
 const auth={status:200,user:{id:user,email:'owner@example.invalid',email_confirmed_at:'yes'},sessionId:session}
 const db={rpc:async(name,args)=>{rpc.push({name,args});return {data:link}}}
 const fetchImpl=async(path,options)=>{
  calls.push({path,method:options.method,redirect:options.redirect})
  if(path.endsWith('/portal-sessions'))return {status:201,json:async()=>({data:{id:'cpls_'+'d'.repeat(26),customer_id:link.customer_id,urls:{general:{overview:url}}}})}
  return {ok:true,json:async()=>({data:path.includes('/subscriptions/')?{id:link.subscription_id,customer_id:link.customer_id}:{id:link.customer_id,email:auth.user.email}})}
 }
 return {args:{db,env,auth,businessId:id,fetchImpl,reauthorize:async()=>true},calls,rpc}
}
test('default off, production and foreign scope never call provider or database',async()=>{
 for(const overrides of [{PADDLE_SANDBOX_PORTAL_ENABLED:'false'},{VERCEL_ENV:'production'},{SUPABASE_URL:'https://other.supabase.co'},{PADDLE_SANDBOX_QA_BUSINESS_ID:user}]){
  const f=fixture();Object.assign(f.args.env,overrides)
  assert.equal((await createSandboxPortal(f.args)).status,404);assert.equal(f.calls.length,0);assert.equal(f.rpc.length,0)
 }
})
test('original owner binding and fresh identity are rechecked around POST',async()=>{
 const f=fixture();assert.deepEqual(await createSandboxPortal(f.args),{status:200,url})
 assert.equal(f.rpc.length,3);assert.deepEqual(f.rpc[0].args,{p_business_id:id,p_user_id:user,p_session_id:session})
 assert.deepEqual(f.calls.map(c=>c.method),['GET','GET','POST']);assert.ok(f.calls.every(c=>c.redirect==='error'))
})
test('foreign identity, missing binding or revoked session do not disclose portal',async()=>{
 const f=fixture();f.args.db.rpc=async()=>({data:null});assert.equal((await createSandboxPortal(f.args)).status,403);assert.equal(f.calls.length,0)
 const g=fixture();g.args.reauthorize=async()=>false;assert.equal((await createSandboxPortal(g.args)).status,403);assert.equal(g.calls.length,2)
 const h=fixture();let n=0;h.args.reauthorize=async()=>++n===1;assert.deepEqual(await createSandboxPortal(h.args),{status:403,error:'Sandbox portal unavailable'});assert.equal(h.calls.length,3)
 const j=fixture();j.args.fetchImpl=async()=>({ok:true,json:async()=>({data:{id:link.customer_id,email:'different@example.invalid'}})});assert.equal((await createSandboxPortal(j.args)).status,403)
})
test('reject live, deceptive, duplicate and malformed portal URLs',()=>{
 assert.equal(validSandboxPortalUrl(url),true)
 for(const bad of [url.replace('sandbox-',''),url.replace('.paddle.com','.paddle.com.example.invalid'),url+'&token=other',url+'#x',url.replace('action=overview','action=cancel_subscription'),url.replace('https:','http:'),url.replace('https://','https://attacker@')])assert.equal(validSandboxPortalUrl(bad),false)
})
