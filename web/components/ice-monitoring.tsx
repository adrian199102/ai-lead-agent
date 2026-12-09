'use client'
import {useState} from 'react'
type Row={session_id:string;lead_id:string;ice_status:string;ice_reason:string|null;ice_attempts:number;ice_accounted_tokens:number;ice_unproductive:number;ice_failures:number;follow_up_status:string|null;assigned_to:string|null}
type Lead={id:string;name:string|null;contact_email:string|null;phone:string|null}
type Member={user_id:string;email?:string}
export function IceMonitoring({rows,leads,members,error}:{rows:Row[];leads:Lead[];members:Member[];error:boolean}){
 const [filter,setFilter]=useState('all')
 const label=(id:string|null)=>id?(members.find(m=>m.user_id===id)?.email||'Workspace member ('+id.slice(0,8)+'…)'):'Unassigned'
 const ids=[...new Set(rows.flatMap(r=>r.assigned_to?[r.assigned_to]:[]))]
 const visible=rows.filter(r=>filter==='all'||(filter==='unassigned'?!r.assigned_to:r.assigned_to===filter))
 return <section id="ice-monitoring" className="mt-8 scroll-mt-6 rounded-2xl border bg-white p-6">
 <h2 className="text-lg font-bold">Intelligent Conversation Engine</h2>
 <p className="text-sm text-slate-500">Latest 100 lead-linked sessions. Limits: 15 AI attempts and 7,000 accounted tokens.</p>
 {error?<p role="alert" className="mt-4 text-red-700">Unable to load conversation monitoring.</p>:<>
 <div className="mt-4 flex flex-wrap items-end gap-3"><label className="text-sm font-medium">Filter by assignee<select className="mt-1 block max-w-full rounded-lg border p-2" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All assignees</option><option value="unassigned">Unassigned</option>{ids.map(id=><option key={id} value={id}>{label(id)}</option>)}</select></label><p aria-live="polite" className="text-sm text-slate-500">{visible.length} of {rows.length} sessions</p></div>
 {!visible.length?<p className="mt-4 text-slate-500">{rows.length?'No sessions match this assignee.':'No monitored conversations yet.'}</p>:<div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Lead','Contact details','AI status','Reason','Attempts','Accounted tokens','No progress','Failures','Follow-up','Assignee'].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{visible.map(r=>{const lead=leads.find(l=>l.id===r.lead_id);return <tr key={r.session_id} className="border-t align-top"><td className="p-3 font-medium">{lead?.name||'Lead details unavailable'}</td><td className="p-3 break-all">{lead?.contact_email&&<div>{lead.contact_email}</div>}{lead?.phone&&<div>{lead.phone}</div>}{!lead?.contact_email&&!lead?.phone&&<span className="text-slate-500">Not available</span>}</td><td className="p-3">{r.ice_status.replaceAll('_',' ')}</td><td className="p-3">{r.ice_reason?.replaceAll('_',' ')||'—'}</td><td className="p-3">{r.ice_attempts}/15</td><td className="p-3">{r.ice_accounted_tokens}/7000</td><td className="p-3">{r.ice_unproductive}</td><td className="p-3">{r.ice_failures}</td><td className="p-3">{r.follow_up_status||'None'}</td><td className="p-3 break-all">{label(r.assigned_to)}</td></tr>})}</tbody></table></div>}</>}
 <a href="#human-follow-ups" className="mt-4 inline-block text-sm font-semibold text-indigo-600">Manage human follow-ups</a></section>
}
