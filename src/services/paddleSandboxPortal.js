import { sandboxPreview } from './paddleSandboxCheckout.js'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const customer=/^ctm_[a-z0-9]{26}$/
const subscription=/^sub_[a-z0-9]{26}$/
const base='https://sandbox-api.paddle.com'
export const portalEnabled=env=>sandboxPreview(env)&&env.SUPABASE_URL==='https://rrpglnllrdvculbslxnn.supabase.co'&&env.PADDLE_SANDBOX_PORTAL_ENABLED==='true'&&uuid.test(env.PADDLE_SANDBOX_QA_BUSINESS_ID??'')
const fail=(status=503)=>({status,error:'Sandbox portal unavailable'})
// Only allow the exact sandbox origin and overview path, no credentials,
// fragments, other query parameters, or duplicate tokens.
export function validSandboxPortalUrl(value){
 if(typeof value!=='string'||value.length>12000)return false
 try{
  const u=new URL(value)
  return u.origin==='https://sandbox-customer-portal.paddle.com'&&!u.username&&!u.password&&!u.hash&&
   /^\/cpl_[a-z0-9]{26}$/.test(u.pathname)&&u.searchParams.getAll('action').length===1&&u.searchParams.get('action')==='overview'&&
   u.searchParams.getAll('token').length===1&&Boolean(u.searchParams.get('token'))&&[...u.searchParams.keys()].length===2
 }catch{return false}
}
export async function createSandboxPortal({db,env,auth,businessId,fetchImpl=fetch,reauthorize}){
 if(!portalEnabled(env)||businessId!==env.PADDLE_SANDBOX_QA_BUSINESS_ID)return fail(404)
 if(auth?.status!==200||!auth.user?.email_confirmed_at||typeof auth.user.email!=='string'||!uuid.test(auth.user.id??'')||!uuid.test(auth.sessionId??'')||typeof reauthorize!=='function')return fail(403)
 if(typeof env.PADDLE_API_KEY!=='string'||!env.PADDLE_API_KEY.startsWith('pdl_sdbx_apikey_'))return fail()
 const args={p_business_id:businessId,p_user_id:auth.user.id,p_session_id:auth.sessionId}
 const same=(a,b)=>a?.business_id===b?.business_id&&a?.customer_id===b?.customer_id&&a?.subscription_id===b?.subscription_id
 const headers={Authorization:'Bearer '+env.PADDLE_API_KEY,Accept:'application/json'}
 try{
  const first=await db.rpc('lookup_sandbox_portal_customer',args)
  if(first.error)return fail()
  const link=first.data
  if(link?.business_id!==businessId||!customer.test(link.customer_id??'')||!subscription.test(link.subscription_id??''))return fail(403)
  // A customer portal is account-wide, not workspace-wide. Require current
  // provider email to equal the original verified app owner's email.
  const res=await fetchImpl(base+'/customers/'+link.customer_id,{method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(8000)})
  if(!res.ok)return fail()
  const {data:c}=await res.json()
  if(c?.id!==link.customer_id||typeof c.email!=='string'||c.email.toLowerCase()!==auth.user.email.toLowerCase())return fail(403)
  const subRes=await fetchImpl(base+'/subscriptions/'+link.subscription_id,{method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(8000)})
  if(!subRes.ok)return fail()
  const {data:s}=await subRes.json()
  if(s?.id!==link.subscription_id||s.customer_id!==link.customer_id)return fail(403)
  if(!await reauthorize())return fail(403)
  const before=await db.rpc('lookup_sandbox_portal_customer',args)
  if(before.error||!same(link,before.data))return fail(403)
  const created=await fetchImpl(base+'/customers/'+link.customer_id+'/portal-sessions',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(8000)})
  if(created.status!==201)return fail()
  const {data:p}=await created.json()
  if(p?.customer_id!==link.customer_id||!/^cpls_[a-z0-9]{26}$/.test(p.id??'')||!validSandboxPortalUrl(p.urls?.general?.overview))return fail()
  if(!await reauthorize())return fail(403)
  const after=await db.rpc('lookup_sandbox_portal_customer',args)
  if(after.error||!same(link,after.data))return fail(403)
  // Return once to the authenticated requester; never persist or log.
  return {status:200,url:p.urls.general.overview}
 }catch{return fail()}
}
