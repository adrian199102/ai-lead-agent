'use client'
import {useEffect,useState} from 'react'
export function WidgetInstallation({widgetId,enabled}:{widgetId:string;enabled:boolean}){
 const [origin,setOrigin]=useState('')
 const [copyStatus,setCopyStatus]=useState('')
 async function copy(value:string,label:string){
  try{await navigator.clipboard.writeText(value);setCopyStatus(label+' copied.')}catch{setCopyStatus('Copy unavailable. Select and copy the text manually.')}
 }
 useEffect(()=>{setOrigin(window.location.origin)},[])
 if(!origin||!/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(origin)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(widgetId))return null
 const link=origin+'/chat/'+widgetId
 const examples=[
 {title:'Floating Chat — preview example',description:'Add a chat button that stays visible as customers browse your website.',code:'<script async src="'+origin+'/widget-preview/bootstrap.js" data-widget-id="'+widgetId+'"></script>'},
 {title:'Embedded Chat — preview example',description:'Place your AI Sales Agent directly within a page on your website.',code:'<iframe src="'+origin+'/embed-direct/'+widgetId+'" title="Website chat" width="100%" height="500" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>'}]
 return <section className="mt-6 space-y-4 border-t pt-4" aria-label="Connect Your AI Sales Agent">
 <h3 className="font-semibold">Connect Your AI Sales Agent</h3>
 <p className="text-sm text-slate-600">Direct Chat Link: {enabled?'Enabled':'Disabled'}. Share only after your chat is ready.</p>
 <a href={link} target="_blank" rel="noopener noreferrer" className="block break-all text-sm text-indigo-700 underline">{link}</a>
 <button type="button" className="rounded border px-3 py-2 text-sm" onClick={()=>void copy(link,'Direct Chat Link')}>Copy Direct Chat Link</button>
 <p className="text-sm text-amber-800">Embedded installation examples are for development reference only. Do not install on customer websites. Live embedded conversations are not available yet.</p>
 {examples.map(item=><div key={item.title} className="space-y-2 rounded-lg border p-3"><h4 className="text-sm font-semibold">{item.title}</h4><p className="text-sm text-slate-600">{item.description}</p><pre className="whitespace-pre-wrap break-all rounded bg-slate-100 p-3 text-xs">{item.code}</pre><button type="button" className="rounded border px-3 py-2 text-sm" onClick={()=>void copy(item.code,item.title)}>Copy Installation Code</button></div>)}
 <p className="text-sm text-slate-600">Add your website address under Authorized Websites before embedding. For social media, messaging apps or websites that block embedded chat, use the Direct Chat Link instead.</p>
 <p role="status" aria-live="polite" className="text-sm text-slate-600">{copyStatus}</p>
 </section>
}
