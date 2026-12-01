'use client'
import { useEffect, useRef, useState } from 'react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import Link from 'next/link'
export default function ResetPassword(){
 const client=useRef<SupabaseClient|null>(null)
 const passwordInput=useRef<HTMLInputElement|null>(null)
 const [reuseError,setReuseError]=useState(false)
 const confirmationInput=useRef<HTMLInputElement|null>(null)
 const started=useRef(false)
 const token=useRef<string|null>(null)
 const [canVerify,setCanVerify]=useState(false)
 const [ready,setReady]=useState(false)
 const [busy,setBusy]=useState(false)
 useEffect(()=>{if(reuseError&&!busy){passwordInput.current?.setCustomValidity('Your new password must be different from your current password.');passwordInput.current?.reportValidity()}},[reuseError,busy])
 const [done,setDone]=useState(false)
 const [password,setPassword]=useState('')
 const [confirm,setConfirm]=useState('')
 const [notice,setNotice]=useState('Validating recovery link…')
 useEffect(()=>{
  if(started.current)return
  started.current=true
  const params=new URLSearchParams(window.location.hash.slice(1))
  window.history.replaceState(null,'',window.location.pathname)
  const hash=params.get('token_hash')
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if(!hash||hash.length>512||! /^[a-zA-Z0-9_-]+$/.test(hash)||!url||!key){setNotice('Invalid or expired recovery link. Request a new link.');return}
  const recovery=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit',storageKey:'isolated-password-recovery'}})
  client.current=recovery
  token.current=hash
  setCanVerify(true);setNotice('Confirm your recovery request to continue.')
 },[])
 async function verify(){
  if(!token.current||!client.current||busy)return
  setBusy(true)
  try{
   const {data,error}=await client.current.auth.verifyOtp({token_hash:token.current,type:'recovery'})
   if(error||!data.session){setNotice('Invalid or expired recovery link. Request a new link.');return}
   setReady(true);setNotice('')
  }catch{setNotice('Recovery unavailable. Request a new link.')}
  finally{token.current=null;setCanVerify(false);setBusy(false)}
 }
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(!ready||busy||!client.current)return
  if(password.length<12)return
  if(password!==confirm){confirmationInput.current?.setCustomValidity('Passwords do not match.');confirmationInput.current?.reportValidity();return}
  setBusy(true);setNotice('')
  try{
   const {error}=await client.current.auth.updateUser({password})
   if(error?.code==='same_password'){setReuseError(true);return}
   if(error){setNotice('Password could not be changed. Check password requirements or request a new link.');return}
   setReady(false);setDone(true);setPassword('');setConfirm('')
   const result=await client.current.auth.signOut({scope:'global'})
   setNotice(result.error?'Password changed. Existing sessions could not be revoked; contact support.':'Password changed. Sign in with your new password.')
  }catch{setNotice('Unable to confirm recovery outcome. Try signing in or request a new link.')}
  finally{setBusy(false)}
 }
 return <main className="flex min-h-screen items-center justify-center p-6"><div className="w-full max-w-md rounded-3xl border bg-white p-9 shadow-xl"><h1 className="text-2xl font-bold">Reset password</h1>{notice&&<p role="status" className="mt-4 text-sm">{notice}</p>}{canVerify&&<button type="button" disabled={busy} onClick={verify} className="mt-6 block rounded-xl bg-indigo-600 p-3 text-white">{busy?'Verifying…':'Continue password reset'}</button>}{ready&&!done&&<form onSubmit={submit} className="mt-6 flex flex-col gap-4"><label>New password<input ref={passwordInput} className="block w-full" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={e=>{setReuseError(false);e.target.setCustomValidity('');setPassword(e.target.value);confirmationInput.current?.setCustomValidity('')}} disabled={busy}/><span className="block text-sm text-slate-500">Use at least 12 characters.</span></label><label>Confirm password<input ref={confirmationInput} className="block w-full" type="password" autoComplete="new-password" minLength={12} required value={confirm} onChange={e=>{e.target.setCustomValidity('');setConfirm(e.target.value)}} disabled={busy}/></label><button disabled={busy} className="rounded-xl bg-indigo-600 p-3 text-white">{busy?'Updating…':'Update password'}</button></form>}<Link className="mt-6 inline-block text-indigo-600" href="/login">Return to sign in</Link></div></main>
}
