'use client'
import {useRef,useState} from 'react'
import {observeQaSubscription} from './subscription-action'
export default function SandboxSubscription({businessId}:{businessId:string}){
 const [eventId,setEventId]=useState('')
 const [pending,setPending]=useState(false)
 const [message,setMessage]=useState('')
 const locked=useRef(false)
 async function observe(){
  if(locked.current||!/^evt_[a-z0-9]{26}$/.test(eventId))return
  locked.current=true
  setPending(true)
  setMessage('Checking authoritative sandbox subscription…')
  try{
   const result=await observeQaSubscription(businessId,eventId)
   setMessage(result==='recorded'||result==='updated'?'PASS — Verified sandbox subscription observation recorded. No access granted.':result==='duplicate'||result==='stale'?'PASS — Existing subscription observation unchanged. No access granted.':result==='unverified'?'Subscription could not be verified. No access granted.':'Subscription verification unavailable. Contact support before retrying.')
  }catch{setMessage('Subscription verification unavailable. Contact support before retrying.')}
  finally{locked.current=false;setPending(false)}
 }
 return <section className="mt-6 border-t pt-5">
  <h2 className="font-semibold">Sandbox subscription verification</h2>
  <p className="mt-2 text-sm text-slate-600">Verify the current provider subscription state for a received lifecycle event. This does not grant access.</p>
  <label htmlFor="sandbox-subscription-event-id" className="mt-4 block text-sm font-medium">Subscription event ID</label>
  <input id="sandbox-subscription-event-id" value={eventId} onChange={e=>setEventId(e.target.value)} disabled={pending} maxLength={30} placeholder="evt_…" className="mt-2 w-full rounded-lg border px-3 py-2 text-sm"/>
  <button type="button" onClick={observe} disabled={pending||!/^evt_[a-z0-9]{26}$/.test(eventId)} className="mt-4 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{pending?'Verifying…':'Verify sandbox subscription'}</button>
  {message&&<p role="status" className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}
 </section>
}
