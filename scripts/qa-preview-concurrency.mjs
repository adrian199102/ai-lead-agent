import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
const env = process.env
const required = ['QA_SUPABASE_KEY','QA_OWNER_A_PASSWORD','QA_OWNER_B_PASSWORD','QA_VIEWER_A_PASSWORD','QA_VERCEL_BYPASS']
const url = 'https://rrpglnllrdvculbslxnn.supabase.co'
const api = 'https://ai-lead-agent-758xro486-adriangraven02-9841.vercel.app'
const run = 'qa-con-' + randomUUID()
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
async function post(id,key,token,message='Synthetic QA: budget 100000, timeline next month',lead=null) {
  const headers={'Content-Type':'application/json','idempotency-key':key,'x-vercel-protection-bypass':env.QA_VERCEL_BYPASS}
  if(token) headers.Authorization='Bearer '+token
  const r=await fetch(api+(lead?'/v1/leads/'+lead+'/messages/inbound':'/v1/leads/qualify'),{method:'POST',headers,body:JSON.stringify({business_id:id,name:run,message}),redirect:'error',signal:AbortSignal.timeout(60000)})
  if(!r.headers.get('content-type')?.includes('application/json')) throw new Error('non-application response')
  return {status:r.status,body:await r.json()}
}
try {
  if(env.QA_CONFIRM !== 'isolated-preview-only' || required.some(k=>!env[k])) throw new Error('configuration')
  const a=await login('qa-owner-a@example.com',env.QA_OWNER_A_PASSWORD,'QA Tenant A','owner')
  const b=await login('qa-owner-b@example.com',env.QA_OWNER_B_PASSWORD,'QA Tenant B','owner')
  const v=await login('qa-viewer-a@example.com',env.QA_VIEWER_A_PASSWORD,'QA Tenant A','viewer')
  if(a.id===b.id || v.id!==a.id) throw new Error('isolation')
  const key=run+'-qualify'
  const batch=await Promise.all(Array.from({length:5},()=>post(a.id,key,a.token)))
  const created=batch.filter(r=>r.status===201)
  check('CON-001',created.length===1 && !!created[0].body.lead_id && batch.every(r=>r.status===201 || (r.status===409 && r.body.error==='Request in progress') || (r.status===200 && r.body.lead_id===created[0].body.lead_id)),batch.map(r=>r.status))
  const lead=created[0].body.lead_id
  const replay=await post(a.id,key,a.token)
  check('CON-001-replay',replay.status===200 && replay.body.lead_id===lead,replay.status)
  const conflict=await post(a.id,key,a.token,'Synthetic QA changed budget')
  check('CON-002-replay',conflict.status===409,conflict.status)
  const conflictKey=run+'-conflict'
  const messages=['Synthetic QA: budget 110000 next month','Synthetic QA: budget 220000 next month']
  const conflicting=await Promise.all(messages.map(message=>post(a.id,conflictKey,a.token,message)))
  const winner=conflicting.findIndex(r=>r.status===201)
  check('CON-002-concurrent',winner>=0 && conflicting[1-winner].status===409 && conflicting[1-winner].body.error==='Idempotency key conflict',conflicting.map(r=>r.status))
  const winnerReplay=await post(a.id,conflictKey,a.token,messages[winner])
  check('CON-002-winner-replay',winnerReplay.status===200 && winnerReplay.body.lead_id===conflicting[winner].body.lead_id,winnerReplay.status)
  const other=await post(b.id,key,b.token)
  check('CON-003',other.status===201 && other.body.lead_id!==lead,other.status)
  for(const [id,tenant,token,expected] of [['missing',a.id,null,401],['invalid',a.id,'invalid-qa-token',401],['foreign',b.id,a.token,403],['viewer',a.id,v.token,403]]) {
    const r=await post(tenant,run+'-denied-'+id,token)
    check('CON-004-'+id,r.status===expected,r.status)
  }
  const inbound=await Promise.all(Array.from({length:5},()=>post(a.id,run+'-inbound',a.token,'Synthetic QA: please follow up next month',lead)))
  const added=inbound.filter(r=>r.status===201)
  check('CON-005',added.length===1 && !!added[0].body.message_id && inbound.every(r=>r.status===201 || (r.status===409 && r.body.error==='Request in progress') || (r.status===200 && r.body.message_id===added[0].body.message_id)),inbound.map(r=>r.status))
  for(const [id,target] of [['foreign',other.body.lead_id],['missing',randomUUID()]]) {
    const r=await post(a.id,run+'-inbound-denied-'+id,a.token,'Synthetic QA',target)
    check('CON-006-'+id,r.status===404,r.status)
  }
  results.push({id:'CON-007',pass:null,note:'Requires controlled database fixture; no artificial failure against customer data'})
  results.push({id:'CON-008',pass:null,note:'Independent database verification required; reservation counts are not provider billing evidence'})
} catch {
  process.exitCode=1
  results.push({note:'Stopped at first failed check or setup error; inspect sanitized statuses. Do not retry writes blindly.'})
} finally {
  for(const c of clients) {try {await c.auth.signOut({scope:'local'})} catch {}}
  console.log(JSON.stringify({run,results},null,2))
}
