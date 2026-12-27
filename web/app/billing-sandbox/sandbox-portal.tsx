'use client'
import {useEffect,useRef,useState} from 'react'
import {openQaSubscriptionPortal} from './portal-action'
import {validSandboxPortalUrl} from '@/lib/sandbox-portal'
export default function SandboxPortal({businessId}:{businessId:string}){
 const [pending,setPending]=useState(false)
 const [failed,setFailed]=useState(false)
 const locked=useRef(false)
 const mounted=useRef(false)
 useEffect(()=>{
  mounted.current=true
  function restored(event:PageTransitionEvent){if(event.persisted){locked.current=false;setPending(false)}}
  window.addEventListener('pageshow',restored)
  return()=>{mounted.current=false;window.removeEventListener('pageshow',restored)}
 },[])
 async function open(){
  if(locked.current)return
  locked.current=true
  setPending(true)
  setFailed(false)
  try{
   const url=await openQaSubscriptionPortal(businessId)
   if(!mounted.current)return
   if(validSandboxPortalUrl(url)){
    // The temporary URL is used directly, never stored in state, links or storage.
    window.location.assign(url)
    return
   }
  }catch{/* Do not report transport, provider or URL details. */}
  if(mounted.current){
   setFailed(true)
   setPending(false)
   // A failed/uncertain request is not automatically retried.
   locked.current=false
  }
 }
 return <section className="mt-6 border-t pt-5">
  <h2 className="font-semibold">Manage subscription</h2>
  <p className="mt-2 text-sm text-slate-600">Open Paddle Sandbox to manage the linked billing account. The portal may show all subscriptions on that account, not just this workspace. This does not activate access.</p>
  <button type="button" disabled={pending} onClick={open} className="mt-4 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{pending?'Opening sandbox portal…':'Manage subscription'}</button>
  {failed&&<p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Sandbox portal unavailable. No access was granted. Contact support before retrying.</p>}
 </section>
}
