'use client'
import {useRef,useState} from 'react'
import {reconcileQaPayment} from './reconciliation-action'
export default function SandboxReconciliation({businessId}:{businessId:string}){
 const [eventId,setEventId]=useState('')
 const [pending,setPending]=useState(false)
 const [message,setMessage]=useState('')
 const locked=useRef(false)
 async function reconcile(){
  if(locked.current||!/^evt_[a-z0-9]{26}$/.test(eventId))return
  locked.current=true
  setPending(true)
  setMessage('Checking authoritative sandbox payment…')
  try{
   const result=await reconcileQaPayment(businessId,eventId)
   setMessage(result==='recorded'?'PASS — Initial sandbox payment evidence recorded. No access granted.':result==='duplicate'?'PASS — Existing payment evidence unchanged. No access granted.':result==='unverified'?'Payment could not be verified. No evidence or access granted.':'Reconciliation unavailable. Contact support before retrying.')
  }catch{setMessage('Reconciliation unavailable. Contact support before retrying.')}
  finally{locked.current=false;setPending(false)}
 }
 return <section className="mt-6 border-t pt-5">
  <h2 className="font-semibold">Sandbox payment reconciliation</h2>
  <p className="mt-2 text-sm text-slate-600">Verify a received completed transaction and record payment evidence only.</p>
  <label htmlFor="sandbox-event-id" className="mt-4 block text-sm font-medium">Completed event ID</label>
  <input id="sandbox-event-id" value={eventId} onChange={e=>setEventId(e.target.value)} disabled={pending} maxLength={30} placeholder="evt_…" className="mt-2 w-full rounded-lg border px-3 py-2 text-sm"/>
  <button type="button" onClick={reconcile} disabled={pending||!/^evt_[a-z0-9]{26}$/.test(eventId)} className="mt-4 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{pending?'Verifying…':'Verify sandbox payment'}</button>
  {message&&<p role="status" className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}
 </section>
}
