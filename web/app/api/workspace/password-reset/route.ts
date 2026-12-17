import { verifyCurrentActiveSession } from '@/lib/supabase/active-session'
import { NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { serverClient } from '@/lib/supabase/server'
import { adminClient, uuid, fail } from '@/lib/website-chat'
export const dynamic='force-dynamic'
export async function POST(request:NextRequest){
 if(process.env.PASSWORD_RECOVERY_ENABLED!=='true')return fail('Recovery unavailable',503)
 const origin=process.env.PASSWORD_RECOVERY_ORIGIN
 if(!origin)return fail('Recovery unavailable',503)
 let base:URL
 try{base=new URL(origin)}catch{return fail('Recovery unavailable',503)}
 if(base.protocol!=='https:'||base.origin!==origin||request.headers.get('origin')!==origin)return fail('Forbidden',403)
 let body:unknown
 try{body=await request.json()}catch{return fail('Invalid request',400)}
 if(!body||typeof body!=='object')return fail('Invalid request',400)
 const {businessId,targetId}=body as Record<string,unknown>
 if(typeof businessId!=='string'||typeof targetId!=='string'||!uuid.test(businessId)||!uuid.test(targetId))return fail('Invalid request',400)
 try{
  const session=await serverClient()
  const active = await verifyCurrentActiveSession(session)
  if (active.status !== 200) {
    const message = active.status === 401 ? 'Unauthorized' : 'Authentication unavailable'
    return fail(message, active.status)
  }
  const user = active.user
  const admin=adminClient()
  const {data,error}=await admin.rpc('authorize_workspace_password_reset',{p_business_id:businessId,p_requester_id:user.id,p_target_id:targetId})
  if(error)return fail(error.code==='42501'?'Forbidden':error.code==='P0001'?'Please retry later':'Recovery unavailable',error.code==='42501'?403:error.code==='P0001'?429:503)
  if(!data||!uuid.test(data.requestId)||data.targetId!==targetId)return fail('Recovery unavailable',503)
  let accepted=false
  try{
   const lookup=await admin.auth.admin.getUserById(targetId)
   const target=lookup.data.user
   if(!lookup.error&&target?.email&&target.email_confirmed_at){
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL
    const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    if(url&&key){
     const recovery=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'}})
     const sent=await recovery.auth.resetPasswordForEmail(target.email,{redirectTo:base.origin+'/reset-password'})
     accepted=!sent.error
    }
   }
  }catch{accepted=false}
  const audit=await admin.from('password_reset_requests').update({outcome:accepted?'accepted':'failed'}).eq('id',data.requestId).eq('outcome','pending').select('id').single()
  if(audit.error||audit.data?.id!==data.requestId)return fail('Request outcome could not be confirmed',503)
  return accepted?Response.json({accepted:true},{headers:{'Cache-Control':'no-store'}}):fail('Recovery unavailable',503)
 }catch{return fail('Recovery unavailable',503)}
}
