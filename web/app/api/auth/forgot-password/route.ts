import { NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { fail } from '@/lib/website-chat'
export const dynamic='force-dynamic'
export async function POST(request:NextRequest){
 const origin=process.env.PASSWORD_RECOVERY_ORIGIN
 if(process.env.PASSWORD_RECOVERY_ENABLED!=='true'||!origin)return fail('Recovery unavailable',503)
 let base:URL
 try{base=new URL(origin)}catch{return fail('Recovery unavailable',503)}
 if(base.protocol!=='https:'||base.origin!==origin||request.headers.get('origin')!==origin)return fail('Forbidden',403)
 let body:unknown
 try{body=await request.json()}catch{return fail('Invalid request',400)}
 const email=(body as {email?:unknown}|null)?.email
 if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email.trim()))return fail('Invalid email',400)
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 if(!url||!key)return fail('Recovery unavailable',503)
 try{
  const recovery=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'}})
  await recovery.auth.resetPasswordForEmail(email.trim(),{redirectTo:base.origin+'/reset-password'})
 }catch{/* Do not disclose account existence or provider response. */}
 return Response.json({accepted:true},{headers:{'Cache-Control':'no-store'}})
}
