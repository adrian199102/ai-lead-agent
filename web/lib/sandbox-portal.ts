// Shared with the client only for the strict URL check; no secrets in this module.
const DEV='https://rrpglnllrdvculbslxnn.supabase.co'
const API='https://ai-lead-agent-api-git-feature-secure-0dfa22-adriangraven02-9841.vercel.app'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
type Env=Record<string,string|undefined>
export function sandboxPortalEnabled(env:Env,businessId:unknown):businessId is string{
 return env.VERCEL==='1'&&env.VERCEL_ENV==='preview'&&env.NEXT_PUBLIC_SUPABASE_URL===DEV&&
  env.PADDLE_SANDBOX_PORTAL_ENABLED==='true'&&typeof businessId==='string'&&uuid.test(businessId)&&
  businessId===env.PADDLE_SANDBOX_QA_BUSINESS_ID
}
export function validSandboxPortalUrl(value:unknown):value is string{
 if(typeof value!=='string'||value.length>12000)return false
 try{
  const u=new URL(value)
  return u.origin==='https://sandbox-customer-portal.paddle.com'&&!u.username&&!u.password&&!u.hash&&
   /^\/cpl_[a-z0-9]{26}$/.test(u.pathname)&&u.searchParams.getAll('action').length===1&&u.searchParams.get('action')==='overview'&&
   u.searchParams.getAll('token').length===1&&Boolean(u.searchParams.get('token'))&&[...u.searchParams.keys()].length===2
 }catch{return false}
}
export async function requestSandboxPortal(env:Env,businessId:unknown,authorize:(id:string)=>Promise<string|null>,fetchImpl:typeof fetch=fetch):Promise<string|null>{
 if(!sandboxPortalEnabled(env,businessId)||!env.AI_LEAD_AGENT_API_BYPASS_SECRET)return null
 try{
  const token=await authorize(businessId)
  if(!token)return null
  const response=await fetchImpl(API+'/v1/billing/sandbox/portal',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,'x-vercel-protection-bypass':env.AI_LEAD_AGENT_API_BYPASS_SECRET},body:JSON.stringify({business_id:businessId}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})
  if(response.status!==200)return null
  const payload:unknown=await response.json()
  if(!payload||typeof payload!=='object'||!('url' in payload)||!validSandboxPortalUrl(payload.url))return null
  return payload.url
 }catch{return null}
}
