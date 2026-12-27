'use client'
import {useRef,useState} from 'react'
import {reviewQaPayment} from './payment-review-action'
export default function SandboxPaymentReview({businessId}:{businessId:string}){
 const [eventId,setEventId]=useState('')
 const [operation,setOperation]=useState<'adjustments'|'renewal_and_adjustments'>('adjustments')
 const [pending,setPending]=useState(false)
 const [message,setMessage]=useState('')
 const locked=useRef(false)
 async function review(){
  if(locked.current||!/^evt_[a-z0-9]{26}$/.test(eventId))return
  locked.current=true
  setPending(true)
  setMessage('Checking authoritative sandbox payment evidence…')
  try{
   const result=await reviewQaPayment(businessId,eventId,operation)
   setMessage(result==='reviewed'?'PASS — Renewal and adjustment review completed. No access granted.':
    ['recorded','updated','duplicate','stale'].includes(result)?'PASS — Adjustment review processed. Holds may apply; no access granted.':
    result==='partial'?'Renewal evidence processed; adjustment review incomplete. No access granted.':
    result==='unverified'?'Evidence could not be verified. No access granted.':'Review unavailable. Contact support before retrying.')
  }catch{setMessage('Review unavailable. Contact support before retrying.')}
  finally{locked.current=false;setPending(false)}
 }
 return <section className="mt-6 border-t pt-5">
  <h2 className="font-semibold">Sandbox payment evidence review</h2>
  <p className="mt-2 text-sm text-slate-600">Review adjustments for an existing verified transaction, or review a renewal and its adjustments together. This never creates payments or grants access.</p>
  <label htmlFor="sandbox-payment-operation" className="mt-4 block text-sm font-medium">Review type</label>
  <select id="sandbox-payment-operation" value={operation} disabled={pending} onChange={e=>setOperation(e.target.value==='renewal_and_adjustments'?'renewal_and_adjustments':'adjustments')} className="mt-2 w-full rounded-lg border px-3 py-2 text-sm">
   <option value="adjustments">Adjustment review only</option>
   <option value="renewal_and_adjustments">Renewal and adjustment review</option>
  </select>
  <label htmlFor="sandbox-payment-event" className="mt-4 block text-sm font-medium">Completed transaction event ID</label>
  <input id="sandbox-payment-event" value={eventId} onChange={e=>setEventId(e.target.value)} disabled={pending} maxLength={30} placeholder="evt_…" className="mt-2 w-full rounded-lg border px-3 py-2 text-sm"/>
  <button type="button" onClick={review} disabled={pending||!/^evt_[a-z0-9]{26}$/.test(eventId)} className="mt-4 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{pending?'Reviewing…':'Review sandbox payment evidence'}</button>
  {message&&<p role="status" className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}
 </section>
}
