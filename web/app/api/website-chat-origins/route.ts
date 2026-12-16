import { NextRequest, NextResponse } from 'next/server'
import { serverClient } from '@/lib/supabase/server'
import { verifyCurrentActiveSession } from '@/lib/supabase/active-session'
import { adminClient, uuid } from '@/lib/website-chat'
import { normalizeWidgetOrigins } from '@/lib/widget-origins'
export const dynamic='force-dynamic'
function reply(body:object,status=200){return NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})}
async function authorize(businessId:string){
 const db=await serverClient()
 const active=await verifyCurrentActiveSession(db)
 if(active.status!==200)return {error:reply({error:active.status===401?'Unauthorized':'Authentication unavailable'},active.status)}
 const {data,error}=await db.from('business_memberships').select('role').eq('business_id',businessId).eq('user_id',active.user.id).maybeSingle()
 if(error)return {error:reply({error:'Settings unavailable'},503)}
 if(!data||!['owner','admin'].includes(data.role))return {error:reply({error:'Forbidden'},403)}
 return {db}
}
export async function GET(request:NextRequest){
 const businessId=request.nextUrl.searchParams.get('business_id')||''
 if(!uuid.test(businessId))return reply({error:'Invalid business'},400)
 try{
  const auth=await authorize(businessId)
  if(auth.error)return auth.error
  const {data,error}=await auth.db.from('website_chat_widgets').select('id').eq('business_id',businessId).maybeSingle()
  if(error)return reply({error:'Settings unavailable'},503)
  if(!data)return reply({error:'Widget unavailable'},404)
  const result=await adminClient().rpc('get_widget_embed_policy',{p_widget_id:data.id}).maybeSingle()
  if(result.error||!result.data)return reply({error:'Settings unavailable'},503)
  const policy=result.data as {id:string;allowed_origins:unknown}
  const origins=normalizeWidgetOrigins(policy.allowed_origins)
  if(policy.id!==data.id||origins===null)return reply({error:'Settings unavailable'},503)
  return reply({origins})
 }catch{return reply({error:'Settings unavailable'},503)}
}
export async function POST(request:NextRequest){
 if(request.headers.get('origin')!==request.nextUrl.origin)return reply({error:'Forbidden origin'},403)
 let body:unknown
 try{body=await request.json()}catch{return reply({error:'Invalid JSON'},400)}
 if(!body||typeof body!=='object'||Array.isArray(body))return reply({error:'Invalid settings'},400)
 const {business_id,origins}=body as {business_id?:unknown;origins?:unknown}
 if(typeof business_id!=='string'||!uuid.test(business_id))return reply({error:'Invalid business'},400)
 const normalized=normalizeWidgetOrigins(origins)
 if(normalized===null)return reply({error:'Enter up to 20 valid HTTPS website origins'},400)
 try{
  const auth=await authorize(business_id)
  if(auth.error)return auth.error
  const {data,error}=await auth.db.rpc('set_widget_allowed_origins',{p_business_id:business_id,p_origins:normalized})
  if(error)return reply({error:'Unable to save settings'},error.code==='28000'?401:error.code==='42501'?403:error.code==='22023'?400:error.code==='P0002'?404:503)
  const saved=normalizeWidgetOrigins(data)
  if(saved===null)return reply({error:'Settings unavailable'},503)
  return reply({origins:saved})
 }catch{return reply({error:'Settings unavailable'},503)}
}
