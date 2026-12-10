'use client'
import { useEffect, useRef, useState } from 'react'
import { browserClient } from '@/lib/supabase/browser'

const categories = ['service','product','pricing','faq','policy'] as const
type Category = typeof categories[number]
type Entry = {id:string;category:Category;title:string;content:string;is_active:boolean}
const empty = {category:'faq' as Category,title:'',content:'',is_active:false}

export function BusinessKnowledge({businessId,role}:{businessId:string;role:string}) {
 const [rows,setRows]=useState<Entry[]>([])
 const [draft,setDraft]=useState(empty)
 const [editing,setEditing]=useState<string|null>(null)
 const [loading,setLoading]=useState(true)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [reload,setReload]=useState(0)
 const editorRef=useRef<HTMLFormElement>(null)
 const titleRef=useRef<HTMLInputElement>(null)
 useEffect(()=>{
  if(editing){editorRef.current?.scrollIntoView({block:'center',behavior:'auto'});titleRef.current?.focus({preventScroll:true})}
 },[editing])
 const canEdit=role==='owner'||role==='admin'
 const activeCount=rows.filter(r=>r.is_active).length
 useEffect(()=>{
  let current=true
  setLoading(true);setError('')
  void (async()=>{
   try {
    const {data,error}=await browserClient().rpc('list_business_knowledge',{p_business_id:businessId})
    if(!current)return
    if(error){setRows([]);setError('Unable to load business knowledge.');return}
    setRows((data||[]) as Entry[])
   } catch {if(current)setError('Unable to load business knowledge.')}
   finally {if(current)setLoading(false)}
  })()
  return ()=>{current=false}
 },[businessId,reload])
 function reset(){setEditing(null);setDraft({...empty})}
 async function save(){
  if(!canEdit||busy||loading)return
  if(!draft.title.trim()||!draft.content.trim()){setError('Enter a title and approved content.');return}
  setBusy(true);setError('');setNotice('')
  try{
   const {error}=await browserClient().rpc('save_business_knowledge',{p_business_id:businessId,p_id:editing,p_category:draft.category,p_title:draft.title.trim(),p_content:draft.content.trim(),p_active:draft.is_active})
   if(error){setError(error.code==='22023'?'Invalid content or active knowledge limit reached.': 'Unable to save business knowledge.');return}
   reset();setNotice(draft.is_active?'Business knowledge saved and active.':'Business knowledge saved as inactive.');setReload(n=>n+1)
  }catch{setError('Unable to save business knowledge.')}
  finally{setBusy(false)}
 }
 return <section id="business-knowledge" className="mt-8 scroll-mt-6 rounded-2xl border bg-white p-6">
  <h2 className="text-lg font-bold">Business knowledge</h2>
  <p className="mt-2 text-sm text-slate-600">Manage approved business facts your AI agent can use in customer conversations. Only active records are supplied as approved business knowledge. Include confirmed pricing, service exclusions, delivery constraints and policies where applicable. A customer’s budget or preferred start date does not establish service affordability or availability. Do not include passwords, personal information or unverified claims.</p>
  <p className="mt-3 text-sm font-semibold">{activeCount} / 10 active records</p>
  {loading?<p className="mt-4 text-sm">Loading business knowledge…</p>:<>
   {!rows.length&&!error&&<p className="mt-4 text-sm text-slate-500">No knowledge records yet.</p>}
   <div className="mt-4 space-y-3">{rows.map(r=><div key={r.id} className="rounded-xl border p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{r.title}</h3><span className="text-xs text-slate-500">{r.category} · {r.is_active?'Active':'Inactive'}</span></div>
    <p className="mt-2 whitespace-pre-wrap break-words text-sm">{r.content}</p>
    {canEdit&&<button type="button" disabled={busy} className="mt-2 text-sm font-semibold text-indigo-600" onClick={()=>{setEditing(r.id);setDraft({category:r.category,title:r.title,content:r.content,is_active:r.is_active});setNotice('');setError('')}}>Edit</button>}
   </div>)}</div>
   {canEdit?<form ref={editorRef} className="mt-6 space-y-3 rounded-xl border p-4" onSubmit={e=>{e.preventDefault();void save()}}>
    <h3 className="font-semibold">{editing?'Edit knowledge':'Add knowledge'}</h3>
    <fieldset disabled={busy} className="space-y-3">
     <label className="block text-sm">Category<select className="mt-1 block w-full rounded-lg border p-2" value={draft.category} onChange={e=>setDraft(d=>({...d,category:e.target.value as Category}))}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
     <label className="block text-sm">Title<input ref={titleRef} required maxLength={100} className="mt-1 block w-full rounded-lg border p-2" value={draft.title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))}/></label>
     <label className="block text-sm">Approved content<textarea required maxLength={380} rows={4} className="mt-1 block w-full rounded-lg border p-2" value={draft.content} onChange={e=>setDraft(d=>({...d,content:e.target.value}))}/><span className="text-xs text-slate-500">{draft.content.length}/380</span></label>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.is_active} onChange={e=>setDraft(d=>({...d,is_active:e.target.checked}))}/>Active — available to the AI agent</label>
     <p className="text-xs text-slate-500">Inactive records are excluded from future approved knowledge context. Previously sent conversation messages are not changed and may remain in conversation history.</p>
     <div className="flex gap-3"><button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?'Saving…':'Save knowledge'}</button>{editing&&<button type="button" onClick={reset} className="text-sm">Cancel</button>}</div>
    </fieldset>
   </form>:<p className="mt-4 text-sm text-slate-500">Read-only access. Only owners and administrators can edit knowledge.</p>}
  </>}
  {error&&<p role="alert" className="mt-3 text-sm text-red-700">{error} <button type="button" disabled={busy||loading} onClick={()=>setReload(n=>n+1)} className="underline">Retry loading</button></p>}
  {notice&&<p role="status" className="mt-3 text-sm text-green-700">{notice}</p>}
 </section>
}
