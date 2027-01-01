import { createWebhookHandler } from './handler.mjs'

// Hard gate: this sandbox endpoint cannot write to any other project.
const DEVELOPMENT_URL='https://rrpglnllrdvculbslxnn.supabase.co'
function projectUrl(){
 const url=Deno.env.get('SUPABASE_URL')?.replace(/\/$/,'')
 if(url!==DEVELOPMENT_URL)throw new Error('Unavailable')
 return url
}
async function record(rpc: 'record_sandbox_billing_event'|'record_sandbox_billing_simulation_event',args:Record<string,string>){
  const url=projectUrl()
  // Prefer current server-only secret keys, with legacy fallback for existing project.
  const keys=Deno.env.get('SUPABASE_SECRET_KEYS')
  const current=keys?JSON.parse(keys).default:undefined
  const legacy=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const key=typeof current==='string'&&current.startsWith('sb_secret_')?current:legacy
  if(!key)throw new Error('Unavailable')
  const headers:Record<string,string>={'Content-Type':'application/json',apikey:key}
  if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
  const res=await fetch(url+'/rest/v1/rpc/'+rpc,{
   method:'POST',headers,body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(3000)
  })
  if(!res.ok)throw new Error('Unavailable')
  return await res.json()
}
Deno.serve(createWebhookHandler({
 getSecret:()=>{projectUrl();return Deno.env.get('PADDLE_SANDBOX_WEBHOOK_SECRET')},
 recordEvent:args=>record('record_sandbox_billing_event',args),
 recordSimulationEvent:args=>record('record_sandbox_billing_simulation_event',args)
}))
