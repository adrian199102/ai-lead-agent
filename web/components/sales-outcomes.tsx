'use client'
import {useRef,useState,useTransition} from 'react'
import {RefreshCw} from 'lucide-react'
import {useRouter} from 'next/navigation'
type Lead={id:string;name:string|null;contact_email?:string|null;phone?:string|null}
function leadLabel(l:Lead){return `${l.name||'Unnamed lead'} — ${l.contact_email||l.phone||'No contact details'} (${l.id.slice(0,8)})`}
type Event={id:string;lead_id:string;outcome:string;evidence:string;created_at:string}
export function SalesOutcomes({businessId,leads,events,loadError}:{businessId:string;leads:Lead[];events:Event[];loadError:boolean}){
 const router=useRouter()
 const [refreshing,startRefresh]=useTransition()
 const [lead,setLead]=useState('')
 const [outcome,setOutcome]=useState('pending')
 const [evidence,setEvidence]=useState('')
 const [confirmed,setConfirmed]=useState(false)
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState('')
 const [error,setError]=useState('')
 const pending=useRef<{id:string;payload:string}|null>(null)
 const locked=useRef(false)
 async function save(){
  if(locked.current||!lead||!evidence.trim()||!confirmed||loadError)return
  locked.current=true;setBusy(true);setError('');setNotice('')
  const payload=JSON.stringify({business_id:businessId,lead_id:lead,outcome,evidence:evidence.trim()})
  try{
   if(pending.current?.payload!==payload)pending.current={id:crypto.randomUUID(),payload}
   const res=await fetch('/api/sales-outcomes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...JSON.parse(payload),id:pending.current.id})})
   const data=await res.json()
   if(!res.ok)throw Error(data.error||'Unable to record outcome')
   pending.current=null;setEvidence('');setConfirmed(false);setNotice('Outcome recorded.');router.refresh()
  }catch(e){setError(e instanceof Error?e.message:'Unable to record outcome')}
  finally{locked.current=false;setBusy(false)}
 }
 return <section id="sales-outcomes" className="mt-8 scroll-mt-6 rounded-2xl border bg-white p-6">
 <h2 className="text-lg font-bold">Sales conversion management</h2>
 <p className="text-sm text-slate-600">Record verified business outcomes. AI interest, qualification and contact consent are not conversions. No external messages or payments are initiated.</p>
 {loadError?<p role="alert" className="mt-4 text-red-700">Unable to load conversion history. Recording is disabled.</p>:<>
 <div className="mt-3"><button type="button" disabled={busy||refreshing} aria-busy={refreshing} onClick={()=>startRefresh(()=>router.refresh())} className="inline-flex items-center gap-2 rounded border px-3 py-1 text-sm text-indigo-700 disabled:opacity-60"><RefreshCw size={16} aria-hidden="true" className={refreshing?"animate-spin":""}/>{refreshing?"Refreshing leads...":"Refresh leads"}</button><span role="status" className="sr-only">{refreshing?"Refreshing leads":""}</span></div>
 <form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();void save()}}>
 <fieldset disabled={busy} className="space-y-3">
 <label className="block text-sm">Lead (latest 50)<select required className="mt-1 block w-full rounded border p-2" value={lead} onChange={e=>{setLead(e.target.value);setConfirmed(false)}}><option value="">Select lead</option>{leads.map(l=><option key={l.id} value={l.id}>{leadLabel(l)}</option>)}</select></label>
 <label className="block text-sm">Outcome<select className="mt-1 block w-full rounded border p-2" value={outcome} onChange={e=>{setOutcome(e.target.value);setConfirmed(false)}}>{['pending','won','lost'].map(o=><option key={o}>{o}</option>)}</select></label>
 <label className="block text-sm">Supporting evidence<textarea required maxLength={2000} className="mt-1 block w-full rounded border p-2" value={evidence} onChange={e=>{setEvidence(e.target.value);setConfirmed(false)}}/></label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I confirm this outcome is supported by business evidence.</label>
 <button disabled={busy||!lead||!evidence.trim()||!confirmed} className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-50">{busy?'Recording…':'Record outcome'}</button>
 </fieldset></form>
 {notice&&<p role="status" className="mt-2 text-green-700">{notice}</p>}{error&&<p role="alert" className="mt-2 text-red-700">{error} Retry unchanged details to reuse the event ID.</p>}
 <h3 className="mt-6 font-semibold">Recent outcome history (latest 100 events, newest insertion first)</h3>
 {!events.length?<p className="text-sm text-slate-500">No recorded outcomes.</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Lead','Outcome','Evidence','Recorded (UTC)'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{events.map(e=><tr key={e.id} className="border-t"><td className="p-2">{(()=>{const l=leads.find(l=>l.id===e.lead_id);return l?leadLabel(l):e.lead_id})()}</td><td className="p-2">{e.outcome}</td><td className="p-2 whitespace-pre-wrap break-words">{e.evidence}</td><td className="p-2">{new Date(e.created_at).toISOString()}</td></tr>)}</tbody></table></div>}
 </>}
 </section>
}
