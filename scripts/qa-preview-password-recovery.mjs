import {createClient} from '@supabase/supabase-js'
import {randomUUID} from 'node:crypto'
import {createInterface} from 'node:readline/promises'
const e=process.env, results=[], run='qa-reset-session-'+randomUUID()
const url='https://rrpglnllrdvculbslxnn.supabase.co', email='adriangraven02+recoveryqa@gmail.com', uid='f2d8fb5e-f59f-4bae-9609-fbba933c4843', id='92b8c7e1-80cd-4d50-b349-0b16d1d05a02'
const clients=[]
let rl
function check(test,ok){results.push({id:test,pass:!!ok});if(!ok)throw Error(test)}
function client(){const c=createClient(url,e.QA_SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});clients.push(c);return c}
async function login(password){const c=client(),r=await c.auth.signInWithPassword({email,password});return {c,...r}}
async function probe(token){const r=await fetch(url+'/rest/v1/rpc/check_current_active_session',{method:'POST',headers:{apikey:e.QA_SUPABASE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('probe');return await r.json()}
try{
 if(e.QA_CONFIRM!=='isolated-password-recovery'||!e.QA_SUPABASE_KEY?.startsWith('sb_publishable_')||!e.QA_RECOVERY_OLD_PASSWORD||!e.QA_RECOVERY_NEW_PASSWORD||e.QA_RECOVERY_NEW_PASSWORD.length<12||e.QA_RECOVERY_NEW_PASSWORD===e.QA_RECOVERY_OLD_PASSWORD||!e.QA_VERCEL_BYPASS)throw Error('configuration')
 const api=new URL('https://ai-lead-agent-3tzi1f2jg-adriangraven02-9841.vercel.app')
 const a=await login(e.QA_RECOVERY_OLD_PASSWORD),b=await login(e.QA_RECOVERY_OLD_PASSWORD)
 if(a.error||b.error||a.data.user?.id!==uid||b.data.user?.id!==uid||!a.data.session||!b.data.session)throw Error('login')
 const m=await a.c.from('business_memberships').select('business_id,role').eq('user_id',uid)
 if(m.error||m.data?.length!==1||m.data[0].business_id!==id||m.data[0].role!=='owner')throw Error('isolation')
 const w=await a.c.from('businesses').select('name').eq('id',id).single()
 if(w.error||w.data?.name!=='QA Password Recovery')throw Error('workspace')
 const tokens=[a.data.session.access_token,b.data.session.access_token]
 const sid=t=>JSON.parse(Buffer.from(t.split('.')[1],'base64url')).session_id
 check('SES-RESET-001',!!sid(tokens[0])&&!!sid(tokens[1])&&sid(tokens[0])!==sid(tokens[1])&&(await probe(tokens[0]))===true&&(await probe(tokens[1]))===true)
 console.log('Two isolated sessions active. In a separate private browser, use the preview application recovery flow for '+email+'. Use the new password you entered locally. Keep this terminal open.')
 rl=createInterface({input:process.stdin,output:process.stdout})
 const confirmed=await rl.question('After the recovery page confirms password changed, type RESET-COMPLETE: ')
 if(confirmed!=='RESET-COMPLETE')throw Error('cancelled')
 check('SES-RESET-004',(await probe(tokens[0]))===false&&(await probe(tokens[1]))===false)
 for(let i=0;i<tokens.length;i++){const r=await fetch(new URL('/v1/leads/qualify',api),{method:'POST',headers:{Authorization:'Bearer '+tokens[i],'Content-Type':'application/json','idempotency-key':run+'-'+i,'x-vercel-protection-bypass':e.QA_VERCEL_BYPASS},body:JSON.stringify({business_id:id,name:run,message:'Synthetic password reset revoked session QA'}),redirect:'error',signal:AbortSignal.timeout(30000)});const body=await r.json();check('SES-RESET-005-'+(i+1),r.status===401&&body.error==='Unauthorized')}
 const old=await login(e.QA_RECOVERY_OLD_PASSWORD)
 check('SES-RESET-007',!!old.error&&old.error.code==='invalid_credentials'&&!old.data.session)
 const fresh=await login(e.QA_RECOVERY_NEW_PASSWORD)
 check('SES-RESET-008',!fresh.error&&fresh.data.user?.id===uid&&!!fresh.data.session&&(await probe(fresh.data.session.access_token))===true)
 console.log('Manual evidence required: SES-RESET-002/003 recovery verification and password update; SES-RESET-006 reopen original email link in a separate private browser and confirm rejection. Never share the link.')
}catch{process.exitCode=1;results.push({note:'Stopped on failed assertion or setup error. Do not retry password reset blindly.'})}
finally{rl?.close();for(const c of clients)try{await c.auth.signOut({scope:'local'})}catch{};console.log(JSON.stringify({run,results},null,2))}
