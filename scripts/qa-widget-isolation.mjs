import {createClient} from '@supabase/supabase-js'
import {randomUUID} from 'node:crypto'

// Isolated development project; only synthetic QA fixtures. No service-role key,
// app chat calls, writes or JWT output. Sign out only the sessions created here.
const e=process.env, url='https://rrpglnllrdvculbslxnn.supabase.co'
const fixtures=[
 {name:'QA Tenant A',email:'qa-owner-a@example.com',business:'8af79142-7874-4e2a-ab7b-e76ff07bcd80',password:e.QA_OWNER_A_PASSWORD},
 {name:'QA Tenant B',email:'qa-owner-b@example.com',business:'ea1898b4-736a-420d-bba2-b8edb4dfce7a',password:e.QA_OWNER_B_PASSWORD}
]
const run='qa-widget-isolation-'+randomUUID(), results=[], clients=[]
function check(id,pass,detail={}){results.push({id,pass:!!pass,...detail});if(!pass)throw Error(id)}
try{
 if(e.QA_CONFIRM!=='isolated-preview-only'||!e.QA_SUPABASE_KEY?.startsWith('sb_publishable_')||fixtures.some(f=>!f.password))throw Error('configuration')
 for(const [i,f] of fixtures.entries()){
  const other=fixtures[1-i],tag=i===0?'A':'B'
  const c=createClient(url,e.QA_SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  clients.push(c)
  const {data,error}=await c.auth.signInWithPassword({email:f.email,password:f.password})
  check(tag+'-login',!error&&!!data.session&&data.user?.email===f.email)
  const token=data.session.access_token
  async function read(table,business,column='business_id'){
   const params=new URLSearchParams({select:'id',[column]:'eq.'+business,limit:'100'})
   const response=await fetch(url+'/rest/v1/'+table+'?'+params,{
    headers:{apikey:e.QA_SUPABASE_KEY,Authorization:'Bearer '+token,Accept:'application/json'},
    redirect:'error',signal:AbortSignal.timeout(15000)
   })
   const body=await response.json().catch(()=>null)
   return {status:response.status,count:Array.isArray(body)?body.length:null,code:typeof body?.code==='string'?body.code:null}
  }
  for(const table of ['businesses','leads','messages']){
   const column=table==='businesses'?'id':'business_id'
   let r=await read(table,f.business,column)
   check(tag+'-own-'+table,r.status===200&&r.count>0,r)
   r=await read(table,other.business,column)
   check(tag+'-foreign-'+table,r.status===200&&r.count===0,r)
  }
  // A has an active QA widget; B intentionally has none.
  const widget=await read('website_chat_widgets',fixtures[0].business)
  check(tag+'-tenant-A-widget',widget.status===200&&(i===0?widget.count===1:widget.count===0),widget)
  // Both roles must be blocked from reading A's private chat sessions directly.
  const sessions=await read('website_chat_sessions',fixtures[0].business)
  check(tag+'-private-sessions',(sessions.status===200&&sessions.count===0)||(sessions.status===403&&sessions.code==='42501'),sessions)
 }
}catch{process.exitCode=1;results.push({note:'Stopped on first failed check or setup error. Verify QA-only environment variables before retrying.'})}
finally{
 for(const c of clients)try{await c.auth.signOut({scope:'local'})}catch{}
 console.log(JSON.stringify({run,results},null,2))
}
