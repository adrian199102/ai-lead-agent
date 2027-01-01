import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sandboxPortalEnabled,validSandboxPortalUrl,requestSandboxPortal} from '../web/lib/sandbox-portal.ts'
const id='b0000000-0000-0000-0000-000000000001'
const url='https://sandbox-customer-portal.paddle.com/cpl_'+'c'.repeat(26)+'?action=overview&token=synthetic'
const env={VERCEL:'1',VERCEL_ENV:'preview',NEXT_PUBLIC_SUPABASE_URL:'https://rrpglnllrdvculbslxnn.supabase.co',PADDLE_SANDBOX_PORTAL_ENABLED:'true',PADDLE_SANDBOX_QA_BUSINESS_ID:id,AI_LEAD_AGENT_API_BYPASS_SECRET:'synthetic-only'}
test('default off, wrong environment and foreign/malformed workspace never authorize or fetch',async()=>{
 for(const [overrides,business] of [[{PADDLE_SANDBOX_PORTAL_ENABLED:undefined},id],[{PADDLE_SANDBOX_PORTAL_ENABLED:'false'},id],[{VERCEL_ENV:'production'},id],[{VERCEL:'0'},id],[{NEXT_PUBLIC_SUPABASE_URL:'https://other.invalid'},id],[{},'foreign'],[{},null],[{PADDLE_SANDBOX_QA_BUSINESS_ID:'bad'},'bad']]){
  const scoped={...env,...overrides}
  assert.equal(sandboxPortalEnabled(scoped,business),false)
  assert.equal(await requestSandboxPortal(scoped,business,()=>assert.fail('auth'),()=>assert.fail('fetch')),null)
 }
})
test('missing bypass or denied/failed auth never fetches',async()=>{
 assert.equal(await requestSandboxPortal({...env,AI_LEAD_AGENT_API_BYPASS_SECRET:undefined},id,()=>assert.fail('auth'),()=>assert.fail('fetch')),null)
 for(const auth of [async()=>null,async()=>{throw Error('denied')}])assert.equal(await requestSandboxPortal(env,id,auth,()=>assert.fail('fetch')),null)
})
test('single explicit authenticated POST, no caching or redirects, only workspace input',async()=>{
 let called=0
 assert.equal(await requestSandboxPortal(env,id,async business=>{assert.equal(business,id);return 'synthetic-session'},async(path,options)=>{
  called++
  assert.equal(path,'https://ai-lead-agent-api-git-feature-secure-0dfa22-adriangraven02-9841.vercel.app/v1/billing/sandbox/portal')
  assert.equal(options.method,'POST');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error')
  assert.deepEqual(JSON.parse(options.body),{business_id:id})
  assert.equal(options.headers.Authorization,'Bearer synthetic-session')
  return {status:200,json:async()=>({url})}
 }),url)
 assert.equal(called,1)
})
test('invalid provider responses fail closed without retry',async()=>{
 const malformed=[null,{}, {url:null},{url:url.replace('sandbox-','')},{url:url.replace('.paddle.com','.paddle.com.example.invalid')},{url:url+'&token=duplicate'},{url:url+'#x'},{url:url.replace('overview','cancel_subscription')},{url:url.replace('https:','http:')},{url:url.replace('https://','https://attacker@')},{url:url+'&extra=1'}]
 assert.equal(validSandboxPortalUrl(url),true)
 for(const body of malformed){
  let called=0
  assert.equal(await requestSandboxPortal(env,id,async()=> 'synthetic-session',async()=>{called++;return {status:200,json:async()=>body}}),null)
  assert.equal(called,1)
 }
 for(const status of [201,302,403,404,500])assert.equal(await requestSandboxPortal(env,id,async()=> 'synthetic-session',async()=>({status,json:()=>assert.fail('error body')})),null)
 assert.equal(await requestSandboxPortal(env,id,async()=> 'synthetic-session',async()=>{throw Error('transport')}),null)
})
test('actual page and action retain owner/session scope and no portal URL in state or links',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
 const page=read('web/app/billing-sandbox/page.tsx'), action=read('web/app/billing-sandbox/portal-action.ts'), component=read('web/app/billing-sandbox/sandbox-portal.tsx')
 assert.ok(page.includes('sandboxPortalEnabled(process.env,selected.id)&&<SandboxPortal key={selected.id}'))
 assert.ok(action.includes('verifyCurrentActiveSession(db)'))
 assert.ok(action.includes("data?.role!=='owner'"))
 assert.ok(action.includes('active.user.email_confirmed_at'))
 assert.ok(action.includes('session?.user.id===active.user.id'))
 assert.ok(component.includes('if(locked.current)return'))
 assert.ok(component.includes('if(!mounted.current)return'))
 assert.ok(component.includes('window.location.assign(url)'))
 assert.doesNotMatch(component,/localStorage|sessionStorage|console\.|href=|setUrl/)
})
