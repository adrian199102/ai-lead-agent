import { NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { adminClient, fail } from '@/lib/website-chat'
export const dynamic='force-dynamic'
function unavailable(reason:string){console.warn('password_recovery_unavailable',reason);return fail('Recovery unavailable',503)}
export async function POST(request:NextRequest){
 const origin=process.env.PASSWORD_RECOVERY_ORIGIN
 if(process.env.PASSWORD_RECOVERY_ENABLED!=='true')return unavailable('feature_disabled')
 if(!origin)return unavailable('origin_missing')
 let base:URL
 try{base=new URL(origin)}catch{return unavailable('origin_invalid')}
 if(base.protocol!=='https:'||base.origin!==origin||request.headers.get('origin')!==origin){console.warn('password_recovery_unavailable','origin_mismatch');return fail('Forbidden',403)}
 let body:unknown
 try{body=await request.json()}catch{return fail('Invalid request',400)}
 const email=(body as {email?:unknown}|null)?.email
 if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email.trim()))return fail('Invalid email',400)
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 if(!url||!key)return unavailable('public_auth_config_missing')
 const secret=process.env.PASSWORD_RECOVERY_HASH_SECRET
 const ip=request.headers.get('x-vercel-forwarded-for')?.trim()
 if(process.env.VERCEL!=='1')return unavailable('runtime_not_vercel')
 if(!secret||secret.length<32)return unavailable('hash_config_invalid')
 if(!ip||!isIP(ip))return unavailable('trusted_ip_invalid')
 const canonicalIp=isIP(ip)===6?new URL('http://['+ip+']/').hostname.slice(1,-1):ip
 const normalized=email.trim().toLowerCase()
 const hash=(scope:string,value:string)=>createHmac('sha256',secret).update(scope+'\u0000'+value).digest('hex')
 const generic=()=>Response.json({accepted:true},{headers:{'Cache-Control':'no-store'}})
 try{
  const {data,error}=await adminClient().rpc('admit_self_service_recovery',{p_email_hash:hash('email',normalized),p_ip_hash:hash('ip',canonicalIp)})
  if(error)return unavailable('admission_rpc_error')
  if(data!==true)return generic()
 }catch{return fail('Recovery unavailable',503)}
 try{
  const recovery=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'}})
  const {error}=await recovery.auth.resetPasswordForEmail(normalized,{redirectTo:base.origin+'/reset-password'})
  if(error)console.warn('password_recovery_delivery','provider_rejected')
 }catch{console.warn('password_recovery_delivery','provider_exception')}
 return generic()
}
