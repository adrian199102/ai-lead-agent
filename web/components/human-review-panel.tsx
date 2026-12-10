'use client'
import { useEffect,useState,useRef } from 'react'
import { useRouter } from 'next/navigation'
type Lead={id:string;name:string|null;source_channel?:string|null;preferred_contact_method?:string|null;contact_email?:string|null;phone?:string|null;contact_consent?:boolean|null}
type Review={id:string;lead_id:string;action:string;note:string|null;reviewer_id:string;created_at:string}
type ReviewerMember={user_id:string;email?:string|null}
type Assessment={lead_id:string;completeness_score:number;missing_fields:string[];qualification_decision:string;next_action:string}
export function HumanReviewPanel({businessId,role,leads,assessments,initialReviews,reviewerMembers,currentUserId}:{businessId:string;role:string;leads:Lead[];assessments:Assessment[];initialReviews:Review[];reviewerMembers:ReviewerMember[];currentUserId:string}) {
 const router=useRouter()
 const dialogRef=useRef<HTMLDialogElement>(null)
 const triggerRef=useRef<HTMLButtonElement|null>(null)
 const [items,setItems]=useState(assessments)
 const [reviews,setReviews]=useState(initialReviews)
 const [leadId,setLeadId]=useState('')
 const [action,setAction]=useState<'approve'|'reject'|'request_info'>('approve')
 const [note,setNote]=useState('')
 const [approved,setApproved]=useState(false)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [success,setSuccess]=useState('')
 const canReview=['owner','admin'].includes(role)
 const sourceLabel=(source?:string|null)=>source==='website'?'Website Chat':source==='whatsapp'?'WhatsApp':source==='internal'?'Internal QA':'Unknown'
 const reviewerEmail=(id:string)=>reviewerMembers.find(m=>m.user_id===id)?.email||'Unknown reviewer'
 useEffect(()=>{setItems(assessments);setReviews(initialReviews);setLeadId('');setAction('approve');setNote('');setApproved(false)},[businessId,assessments,initialReviews])
 const queue=items.filter(a=>a.qualification_decision==='pending'&&a.completeness_score===100&&a.next_action==='review_qualification')
 const selected=queue.find(a=>a.lead_id===leadId)
 const selectedLead=leads.find(l=>l.id===leadId)
 const consentLabel=(l?:Lead)=>l?.contact_consent===true?'Granted':l?.contact_consent===false?'Not granted':'Unknown'
 useEffect(()=>{const d=dialogRef.current;if(!d)return;if(canReview&&selected){if(!d.open)d.showModal()}else if(d.open)d.close()},[canReview,selected])
 function closeReview(){if(busy)return;setLeadId('');setApproved(false);setNote('');setError('');triggerRef.current?.focus()}
 async function submit(){
  if(!canReview||!selected||!approved||busy)return
  setBusy(true);setError('');setSuccess('')
  try{
   const response=await fetch('/api/qualification-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    business_id:businessId,lead_id:leadId,action,note,approved:true
   })})
   const data=await response.json()
   if(!response.ok)throw new Error(data.error||'Review failed')
   const decision=action==='approve'?'qualified':action==='reject'?'disqualified':'pending'
   setItems(previous=>previous.map(a=>a.lead_id===leadId?{...a,qualification_decision:decision,next_action:action==='request_info'?'human_follow_up':'complete'}:a))
   setReviews(previous=>[{id:data.result?.[0]?.audit_id||crypto.randomUUID(),lead_id:leadId,action,note:note.trim()||null,reviewer_id:currentUserId,created_at:new Date().toISOString()},...previous])
   setSuccess('Review saved. '+(action==='request_info'?'The lead needs manual follow-up.':'Decision finalized.'))
   setApproved(false);setNote('');setLeadId('')
   router.refresh()
  }catch(e){setError(e instanceof Error?e.message:'Review failed')}
  finally{setBusy(false)}
 }
 return <section id="human-reviews" className="mt-8 rounded-2xl border bg-white p-6">
  <h2 className="text-lg font-bold">Qualification review</h2>
  <p className="mt-1 text-sm text-slate-600">Review queue · owner/admin decisions · auditable actions</p>
  <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm"><strong>Ready for review: {queue.length}</strong><p className="mt-1 text-slate-500">Only complete, pending qualification assessments are shown here. Qualification completeness does not imply contact consent or contact readiness. The queue updates automatically after review and follow-up actions.</p></div>
  <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="p-3">Lead</th><th className="p-3">Source</th><th className="p-3">Preferred channel</th><th className="p-3">Contact details</th><th className="p-3">Contact consent</th><th className="p-3">Qualification completeness</th><th className="p-3">Decision</th><th className="p-3">Action</th></tr></thead><tbody>{queue.map(a=><tr key={a.lead_id} className="border-b"><td className="p-3">{leads.find(l=>l.id===a.lead_id)?.name||'Lead'} <span className="block text-xs text-slate-500">{a.lead_id.slice(0,8)}</span><span className="block break-all text-xs text-slate-600">{(()=>{const l=leads.find(l=>l.id===a.lead_id);return l?.contact_consent===true?[l.contact_email,l.phone].filter(Boolean).join(' · ')||'Missing contact details':'Contact not authorized'})()}</span></td><td className="p-3">{sourceLabel(leads.find(l=>l.id===a.lead_id)?.source_channel)}</td><td className="p-3">{leads.find(l=>l.id===a.lead_id)?.preferred_contact_method||'Not selected'}</td><td className="p-3">{(()=>{const l=leads.find(l=>l.id===a.lead_id);return !l?'Unavailable':!l.contact_consent?'Not authorized':(l.preferred_contact_method==='email'?l.contact_email:l.phone)||'Missing contact details'})()}</td><td className="p-3">{(()=>{const l=leads.find(l=>l.id===a.lead_id);return consentLabel(l)})()}</td><td className="p-3">{a.completeness_score}%</td><td className="p-3">{a.qualification_decision}</td><td className="p-3">{canReview?<button type="button" className="rounded-lg border px-3 py-1 text-indigo-700" disabled={busy} onClick={e=>{triggerRef.current=e.currentTarget;setLeadId(a.lead_id);setAction('approve');setNote('');setApproved(false);setError('');setSuccess('')}}>Review</button>:'Read only'}</td></tr>)}</tbody></table>{queue.length===0&&<p className="p-4 text-sm text-slate-500">No leads currently awaiting review.</p>}</div>
  <dialog ref={dialogRef} aria-labelledby="review-title" onCancel={e=>{e.preventDefault();closeReview()}} className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border bg-white p-6 shadow-xl backdrop:bg-slate-900/50">{canReview&&selected&&<div><div className="flex items-center justify-between gap-3"><h3 id="review-title" className="text-lg font-semibold">Review selected lead</h3><button type="button" disabled={busy} onClick={closeReview} className="rounded-lg border px-3 py-1 text-sm">Close</button></div><p className="mt-2 font-medium">{leads.find(l=>l.id===leadId)?.name||'Lead'}</p><p className="mt-1 text-xs text-slate-500">{leadId}</p><p className="mt-2 text-sm">Completeness: {selected.completeness_score}%</p><div className="mt-3 rounded-lg border p-3 text-sm"><p><strong>Contact consent:</strong> {consentLabel(selectedLead)}</p><p><strong>Preferred channel:</strong> {selectedLead?.preferred_contact_method||"Not selected"}</p><p><strong>Contact details:</strong> {selectedLead?.contact_consent===true?(selectedLead.preferred_contact_method==="email"?selectedLead.contact_email:selectedLead.phone)||"Missing contact details":"Not authorized"}</p></div>
   <label className="mt-4 block text-sm font-semibold" htmlFor="review-action">Decision</label>
   <select id="review-action" className="mt-2 w-full rounded-lg border p-2 text-sm" value={action} onChange={e=>{setAction(e.target.value as typeof action);setApproved(false)}}>
    <option value="approve">Approve — qualified</option><option value="reject">Reject — disqualified</option><option value="request_info">Request more information — manual follow-up</option>
   </select>
   <label htmlFor="review-note" className="mt-4 block text-sm font-semibold">Review note {action==='approve'?'(optional)':'(required)'}</label>
   <textarea id="review-note" rows={3} maxLength={2000} className="mt-2 w-full rounded-lg border p-3 text-sm" value={note} onChange={e=>setNote(e.target.value)} placeholder="Reason or additional information needed"/>
   <label className="mt-3 flex gap-2 text-sm"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/> I confirm this human review decision.</label>
   <button type="button" disabled={!approved||busy||(action!=='approve'&&!note.trim())} className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" onClick={()=>void submit()}>{busy?'Saving…':'Submit review'}</button>
  {error&&<p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </div>}</dialog>
  {!selected&&error&&<p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  {success&&<p role="status" className="mt-3 text-sm text-green-700">{success}</p>}
  <h3 className="mt-7 font-semibold">Review audit history</h3>
  <div className="mt-3 max-h-72 overflow-y-auto">{reviews.length===0?<p className="text-sm text-slate-500">No review actions recorded.</p>:reviews.map(r=><div key={r.id} className="border-b py-3 text-sm"><strong>{r.action.replace('_',' ')}</strong> · {leads.find(l=>l.id===r.lead_id)?.name||r.lead_id}<p className="text-xs text-slate-500">{r.created_at} · Reviewer: {reviewerEmail(r.reviewer_id)}</p>{r.note&&<p className="mt-1 whitespace-pre-wrap">{r.note}</p>}</div>)}</div>
 </section>
}
