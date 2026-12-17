'use client'
import {useEffect,useState} from 'react'
export function WidgetInstallation({widgetId,enabled}:{widgetId:string;enabled:boolean}){
 const [origin,setOrigin]=useState('')
 useEffect(()=>{setOrigin(window.location.origin)},[])
 if(!origin||!/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(origin)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(widgetId))return null
 const link=origin+'/chat/'+widgetId
 const examples=[
 {title:'JavaScript widget — preview example',description:'For websites that permit external scripts. A hosted link is recommended as a fallback.',code:'<script async src="'+origin+'/widget-preview/bootstrap.js" data-widget-id="'+widgetId+'"></script>'},
 {title:'Standalone iframe — preview example',description:'For websites that allow iframes but not custom JavaScript.',code:'<iframe src="'+origin+'/embed-direct/'+widgetId+'" title="Website chat" width="100%" height="500" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>'}]
 return <section className="mt-6 space-y-4 border-t pt-4" aria-label="Installation options">
 <h3 className="font-semibold">Installation options</h3>
 <p className="text-sm text-slate-600">Hosted chat link: {enabled?'Enabled':'Disabled'}. Share only after your chat is ready.</p>
 <a href={link} target="_blank" rel="noopener noreferrer" className="block break-all text-sm text-indigo-700 underline">{link}</a>
 <p className="text-sm text-amber-800">Embedded installation examples are for development reference only. Do not install on customer websites. Live embedded conversations are not available yet.</p>
 {examples.map(item=><div key={item.title} className="space-y-2 rounded-lg border p-3"><h4 className="text-sm font-semibold">{item.title}</h4><p className="text-sm text-slate-600">{item.description}</p><pre className="whitespace-pre-wrap break-all rounded bg-slate-100 p-3 text-xs">{item.code}</pre></div>)}
 <p className="text-sm text-slate-600">Authorize the exact HTTPS website origin before embedding. For social channels or website builders that block embeds, use the hosted chat link instead.</p>
 </section>
}
