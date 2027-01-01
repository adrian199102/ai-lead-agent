'use client'
import {useEffect,useState} from 'react'
import {normalizeWidgetOrigins} from '@/lib/widget-origins'
export function WidgetOriginSettings({businessId}:{businessId:string}){
 const [draft,setDraft]=useState('')
 const [loaded,setLoaded]=useState(false)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [message,setMessage]=useState('')
 useEffect(()=>{
  const controller=new AbortController()
  setLoaded(false);setDraft('');setError('');setMessage('')
  fetch('/api/website-chat-origins?business_id='+encodeURIComponent(businessId),{signal:controller.signal,cache:'no-store'})
   .then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||'Unable to load');const origins=normalizeWidgetOrigins(data.origins);if(origins===null)throw new Error('Invalid configuration');if(!controller.signal.aborted){setDraft(origins.join('\n'));setLoaded(true)}})
   .catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Unable to load')})
  return ()=>controller.abort()
 },[businessId])
 async function save(){
  const origins=normalizeWidgetOrigins(draft.split('\n').map(x=>x.trim()).filter(Boolean))
  setError('');setMessage('')
  if(origins===null){setError('Enter up to 20 valid HTTPS website origins, one per line.');return}
  setBusy(true)
  try{
   const r=await fetch('/api/website-chat-origins',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({business_id:businessId,origins})})
   const data=await r.json();if(!r.ok)throw new Error(data.error||'Unable to save')
   const saved=normalizeWidgetOrigins(data.origins);if(saved===null)throw new Error('Invalid configuration')
   setDraft(saved.join('\n'));setMessage('Authorized websites saved.')
  }catch(e){setError(e instanceof Error?e.message:'Unable to save')}finally{setBusy(false)}
 }
 return <div className="mt-6 border-t pt-5">
  <h3 className="font-semibold">Authorized Websites</h3>
  <p className="mt-1 text-sm text-slate-600">Add the HTTPS addresses of websites where your chat may appear, one per line. Leave the list empty to prevent embedding. Direct Chat Links remain separate. Embedded chat is not yet available.</p>
  <label htmlFor="widget-origins" className="mt-3 block text-sm font-medium">Website addresses</label>
  <textarea id="widget-origins" rows={5} disabled={!loaded||busy} value={draft} onChange={e=>{setDraft(e.target.value);setMessage('')}} placeholder="https://www.example.com" className="mt-1 w-full rounded-lg border p-3 text-sm disabled:opacity-50"/>
  <button type="button" disabled={!loaded||busy} onClick={()=>void save()} className="mt-3 rounded-lg bg-indigo-600 px-4 py-2 text-white disabled:opacity-40">{busy?'Saving…':'Save authorized websites'}</button>
  {error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
  {message&&<p role="status" className="mt-2 text-sm text-green-700">{message}</p>}
 </div>
}
