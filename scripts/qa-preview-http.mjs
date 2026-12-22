import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
const env = process.env
const required = ['QA_SUPABASE_KEY','QA_OWNER_A_PASSWORD','QA_OWNER_B_PASSWORD','QA_VIEWER_A_PASSWORD','QA_VERCEL_BYPASS']
const url = 'https://rrpglnllrdvculbslxnn.supabase.co'
const api = 'https://ai-lead-agent-w3oz6o1n0-adriangraven02-9841.vercel.app'
const run = 'qa-http-' + randomUUID()
const results = []
const check = (id, ok, status) => { results.push({id, pass: !!ok, ...(status === undefined ? {} : {status})}); if (!ok) throw new Error(id) }
const clients = []
async function login(email, password, workspace, role) {
  const c = createClient(url, env.QA_SUPABASE_KEY, {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  clients.push(c)
  const {data,error} = await c.auth.signInWithPassword({email,password})
  if(error || !data.session || data.user.email !== email) throw new Error('login')
  const {data: memberships,error: me} = await c.from('business_memberships').select('business_id,role').eq('user_id',data.user.id)
  if(me || memberships?.length !== 1 || memberships[0].role !== role) throw new Error('membership')
  const {data: business,error: be} = await c.from('businesses').select('id,name').eq('id',memberships[0].business_id).single()
  if(be || business.name !== workspace) throw new Error('workspace')
  return {c, id:business.id, token:data.session.access_token}
}
async function post(id,key,token,message='Synthetic QA: budget 100000, timeline next month') {
  const headers={'Content-Type':'application/json','idempotency-key':key,'x-vercel-protection-bypass':env.QA_VERCEL_BYPASS}
  if(token) headers.Authorization='Bearer '+token
  const r=await fetch(api+'/v1/leads/qualify',{method:'POST',headers,body:JSON.stringify({business_id:id,name:run,message}),redirect:'error',signal:AbortSignal.timeout(60000)})
  if(!r.headers.get('content-type')?.includes('application/json')) throw new Error('non-application response')
  return {status:r.status,body:await r.json()}
}
try {
  if(env.QA_CONFIRM !== 'isolated-preview-only' || required.some(k=>!env[k])) throw new Error('configuration')
  const a=await login('qa-owner-a@example.com',env.QA_OWNER_A_PASSWORD,'QA Tenant A','owner')
  const b=await login('qa-owner-b@example.com',env.QA_OWNER_B_PASSWORD,'QA Tenant B','owner')
  const v=await login('qa-viewer-a@example.com',env.QA_VIEWER_A_PASSWORD,'QA Tenant A','viewer')
  if(a.id===b.id || v.id!==a.id) throw new Error('isolation')
  for(const [id,tenant,token,expected] of [['HTTP-001',a.id,null,401],['HTTP-002',a.id,'invalid-qa-token',401],['HTTP-003',b.id,a.token,403],['HTTP-004',a.id,v.token,403]]) {
    const r=await post(tenant,run+'-'+id,token)
    check(id,r.status===expected && r.body.error===(expected===401?'Unauthorized':'Forbidden'),r.status)
  }
  const ra=await post(a.id,run+'-a',a.token)
  check('HTTP-005',ra.status===201 && !!ra.body.lead_id,ra.status)
  const rb=await post(b.id,run+'-b',b.token)
  check('HTTP-006',rb.status===201 && !!rb.body.lead_id && rb.body.lead_id!==ra.body.lead_id,rb.status)
  const replay=await post(a.id,run+'-a',a.token)
  check('HTTP-007',replay.status===200 && replay.body.lead_id===ra.body.lead_id && replay.body.duplicate===true,replay.status)
  const conflict=await post(a.id,run+'-a',a.token,'Synthetic QA: changed budget 200000')
  check('HTTP-008',conflict.status===409,conflict.status)
  for(const [actor,own,foreign] of [[a,ra.body.lead_id,rb.body.lead_id],[b,rb.body.lead_id,ra.body.lead_id],[v,ra.body.lead_id,rb.body.lead_id]]) {
    const {data,error}=await actor.c.from('leads').select('id').in('id',[own,foreign])
    if(error || data.length!==1 || data[0].id!==own) throw new Error('HTTP-009')
  }
  check('HTTP-009',true)
  results.push({id:'HTTP-010',pass:null,note:'Requires independent privileged database persistence verification'})
} catch {
  process.exitCode=1
  results.push({note:'Stopped at first failed check or setup error; inspect sanitized statuses. Do not retry writes blindly.'})
} finally {
  for(const c of clients) {try {await c.auth.signOut({scope:'local'})} catch {}}
  console.log(JSON.stringify({run,results},null,2))
}
