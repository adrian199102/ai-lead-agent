import {createClient} from '@supabase/supabase-js'
import {randomUUID} from 'node:crypto'
const e=process.env, results=[], run='qa-global-session-'+randomUUID()
const url='https://rrpglnllrdvculbslxnn.supabase.co'
let c, second
function check(id,ok,status){results.push({id,pass:!!ok,status});if(!ok)throw Error(id)}
try {
 if(e.QA_CONFIRM!=='isolated-global-signout-qa-owner-a'||!e.QA_SUPABASE_KEY?.startsWith('sb_publishable_')||!e.QA_OWNER_A_PASSWORD||!e.QA_VERCEL_BYPASS)throw Error('configuration')
 const api=new URL(e.QA_API_PREVIEW)
 if(api.protocol!=='https:'||!/^ai-lead-agent-[a-z0-9]+-adriangraven02-9841\.vercel\.app$/.test(api.hostname)||api.pathname!=='/'||api.search||api.hash||api.username||api.password)throw Error('preview')
 c=createClient(url,e.QA_SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
 const {data,error}=await c.auth.signInWithPassword({email:'qa-owner-a@example.com',password:e.QA_OWNER_A_PASSWORD})
 if(error||!data.session||data.user.email!=='qa-owner-a@example.com')throw Error('login')
 const token=data.session.access_token
 const {data:m,error:me}=await c.from('business_memberships').select('business_id,role').eq('user_id',data.user.id)
 if(me||m?.length!==1||m[0].role!=='owner')throw Error('membership')
 const id=m[0].business_id
 const {data:b,error:be}=await c.from('businesses').select('name').eq('id',id).single()
 if(be||b.name!=='QA Tenant A')throw Error('workspace')
 const raw=async(path,body)=>{const r=await fetch(url+'/rest/v1/'+path,{method:body?'POST':'GET',headers:{apikey:e.QA_SUPABASE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});return {status:r.status,data:await r.json()}}
 const probe=await raw('rpc/check_current_active_session',{})
 check('SES-LIVE-001',probe.status===200&&probe.data===true,probe.status)
 const read=await raw('businesses?select=id&id=eq.'+id)
 check('SES-LIVE-002',read.status===200&&read.data?.length===1,read.status)
 const rpc=await raw('rpc/list_workspace_members',{p_business_id:id})
 check('SES-LIVE-003',rpc.status===200&&Array.isArray(rpc.data),rpc.status)
 second=createClient(url,e.QA_SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
 const other=await second.auth.signInWithPassword({email:'qa-owner-a@example.com',password:e.QA_OWNER_A_PASSWORD})
 if(other.error||!other.data.session||other.data.user.id!==data.user.id)throw Error('second login')
 const otherToken=other.data.session.access_token
 const sessionId=t=>JSON.parse(Buffer.from(t.split('.')[1],'base64url').toString('utf8')).session_id
 check('SES-GLOBAL-001',!!sessionId(token)&&!!sessionId(otherToken)&&sessionId(token)!==sessionId(otherToken))
 const otherProbe=async()=>{const r=await fetch(url+'/rest/v1/rpc/check_current_active_session',{method:'POST',headers:{apikey:e.QA_SUPABASE_KEY,Authorization:'Bearer '+otherToken,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)});return {status:r.status,data:await r.json()}}
 const before=await otherProbe()
 check('SES-GLOBAL-002',before.status===200&&before.data===true,before.status)
 const signout=await c.auth.signOut({scope:'global'})
 check('SES-LIVE-004',!signout.error)
 const after=await otherProbe()
 check('SES-GLOBAL-003',after.status===200&&after.data===false,after.status)
 const revoked=await raw('rpc/check_current_active_session',{})
 check('SES-LIVE-005',revoked.status===200&&revoked.data===false,revoked.status)
 const denied=await raw('businesses?select=id&id=eq.'+id)
 check('SES-LIVE-006',denied.status===200&&Array.isArray(denied.data)&&denied.data.length===0,denied.status)
 const deniedRpc=await raw('rpc/list_workspace_members',{p_business_id:id})
 check('SES-LIVE-007',! (deniedRpc.status>=200&&deniedRpc.status<300)&&deniedRpc.data?.code==='28000',deniedRpc.status)
 const res=await fetch(new URL('/v1/leads/qualify',api),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','idempotency-key':run,'x-vercel-protection-bypass':e.QA_VERCEL_BYPASS},body:JSON.stringify({business_id:id,name:run,message:'Synthetic revoked session QA'}),redirect:'error',signal:AbortSignal.timeout(30000)})
 const body=await res.json()
 results.push({id:'SES-LIVE-008-diagnostic',status:res.status,applicationErrorMatches:body.error==='Unauthorized',hasErrorField:Object.hasOwn(body,'error'),hasMessageField:Object.hasOwn(body,'message'),vercelMitigated:res.headers.has('x-vercel-mitigated'),contentTypeJson:res.headers.get('content-type')?.includes('application/json')===true})
 check('SES-LIVE-008',res.status===401&&body.error==='Unauthorized',res.status)
 const otherRes=await fetch(new URL('/v1/leads/qualify',api),{method:'POST',headers:{Authorization:'Bearer '+otherToken,'Content-Type':'application/json','idempotency-key':run+'-second','x-vercel-protection-bypass':e.QA_VERCEL_BYPASS},body:JSON.stringify({business_id:id,name:run,message:'Synthetic globally revoked session QA'}),redirect:'error',signal:AbortSignal.timeout(30000)})
 const otherBody=await otherRes.json()
 check('SES-GLOBAL-004',otherRes.status===401&&otherBody.error==='Unauthorized',otherRes.status)
} catch {process.exitCode=1;results.push({note:'Stopped on first failed assertion or setup error. Do not retry writes blindly.'})}
finally {if(second)try{await second.auth.signOut({scope:'local'})}catch{};if(c)try{await c.auth.signOut({scope:'local'})}catch{};console.log(JSON.stringify({run,results},null,2))}
