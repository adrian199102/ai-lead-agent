'use client'

import { useCallback, useEffect, useState } from 'react'

type Lead = { id: string; name: string | null; contact_email?:string|null; phone?:string|null }
type Message = { id: string; direction: string; message: string; created_at: string }
type Snapshot = { messages: Message[]; assessment: { completeness_score: number; missing_fields: string[]; next_action: string; qualification_decision: string } | null; qualification: { budget: string | null; timeline: string | null } | null }

export function ConversationsPanel({businessId,leads}:{businessId:string;role:string;leads:Lead[];currencyCode:string}) {
  const [leadId,setLeadId] = useState(leads[0]?.id || '')
  const [loaded,setLoaded] = useState<{businessId:string;leadId:string;data:Snapshot} | null>(null)
  const snapshot=loaded?.businessId===businessId&&loaded.leadId===leadId?loaded.data:null
  const [loading,setLoading] = useState(false)
  const [error,setError] = useState('')
  const load = useCallback(async () => {
    if (!leadId) { setLoaded(null); return }
    setLoading(true)
    try {
      const response=await fetch('/api/conversations?business_id='+encodeURIComponent(businessId)+'&lead_id='+encodeURIComponent(leadId),{cache:'no-store'})
      const data=await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to load conversation')
      setLoaded({businessId,leadId,data})
      setError('')
    } catch(e) { setError(e instanceof Error ? e.message : 'Unable to load conversation') }
    finally { setLoading(false) }
  },[businessId,leadId])
  useEffect(() => { void load() },[load])
  // A router.refresh() supplies a new leads array even when the selected workspace
  // and lead have not changed. Never reset the conversation for that case.
  useEffect(() => { setLeadId(leads[0]?.id || '');setLoaded(null) },[businessId])
  // Preserve the selected lead across server revalidation; only fall back if it
  // is genuinely no longer in the refreshed list.
  useEffect(() => { setLeadId(current => leads.some(l=>l.id===current) ? current : (leads[0]?.id || '')) },[leads])
  return <section id="conversations" className="mt-8 rounded-2xl border bg-white p-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Conversations</h2><p className="mt-1 text-sm text-slate-600">Review lead conversations and qualification details.</p></div>
      <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={()=>void load()} disabled={loading}>Refresh history</button></div>
    <label htmlFor="conversation-lead" className="mt-5 block text-sm font-semibold">Lead conversation</label>
    <select id="conversation-lead" className="mt-2 w-full rounded-xl border p-3 text-sm" value={leadId} onChange={e=>{setLeadId(e.target.value);setLoaded(null);setError('')}}>
      {!leads.length&&<option value="">No eligible leads</option>}
      {leads.map(l=><option key={l.id} value={l.id}>{l.name||'Unnamed lead'} — {[l.contact_email,l.phone].filter(Boolean).join(' · ')||'No contact details recorded'} ({l.id.slice(0,8)})</option>)}
    </select>
    {snapshot?.assessment&&<div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
      <p><strong>Completeness:</strong> {snapshot.assessment.completeness_score}%</p>
      <p><strong>Next action:</strong> {snapshot.assessment.next_action}</p>
      <p><strong>Missing:</strong> {snapshot.assessment.missing_fields.join(', ')||'None'}</p>
      <p><strong>Budget:</strong> {snapshot.qualification?.budget||'Not provided'}</p>
      <p><strong>Timeline:</strong> {snapshot.qualification?.timeline||'Not provided'}</p>
      <p><strong>Decision:</strong> {snapshot.assessment.qualification_decision}</p>
    </div>}
    {snapshot&&!loading&&!error&&<details className="mt-4 rounded-xl border p-4 text-sm"><summary className="cursor-pointer font-semibold">Customer-stated context</summary><p className="mt-2 text-xs text-slate-500">First and latest customer messages within the loaded history (up to 200 messages). These are verbatim excerpts, not inferred goals or objections.</p>{(()=>{const inbound=snapshot.messages.filter(m=>m.direction==='inbound');const excerpts=inbound.length>1?[inbound[0],inbound[inbound.length-1]]:inbound;return excerpts.length?excerpts.map((m,i)=><div key={m.id} className="mt-3 rounded-lg bg-slate-50 p-3"><strong>{i===0?'First customer message':'Latest loaded customer message'}</strong><p className="mt-1 whitespace-pre-wrap break-words">{m.message}</p></div>):<p className="mt-2">No customer messages recorded.</p>})()}</details>}
    <div aria-live="polite" className="mt-4 max-h-[480px] space-y-3 overflow-y-auto rounded-xl border bg-slate-50 p-4">
      {loading&&<p className="text-sm text-slate-500">Loading conversation…</p>}
      {!loading&&snapshot?.messages.length===0&&<p className="text-sm text-slate-500">No messages yet.</p>}
      {snapshot?.messages.map(m=><div key={m.id} className={'flex '+(m.direction==='outbound'?'justify-end':'justify-start')}>
        <div className={'max-w-[85%] rounded-xl p-3 text-sm '+(m.direction==='outbound'?'bg-indigo-100':'border bg-white')}>
          <p className="mb-1 text-xs font-semibold text-slate-600">{m.direction==='outbound'?'Agent':'Lead / inbound'}</p>
          <p className="whitespace-pre-wrap break-words">{m.message}</p>
          <p className="mt-2 text-xs text-slate-500">{m.created_at}</p>
        </div></div>)}
    </div>
    {error&&<p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </section>
}
