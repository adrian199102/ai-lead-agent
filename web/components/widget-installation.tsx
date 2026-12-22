'use client'
import {useEffect,useState} from 'react'
export function WidgetInstallation({widgetId,enabled}:{widgetId:string;enabled:boolean}){
 const [platform,setPlatform]=useState('custom')
 const guides=[
 {id:'custom',name:'Custom website',method:'Floating Chat or Embedded Chat',steps:'Ask your website administrator to add the installation code to a page or shared website template.'},
 {id:'wordpress',name:'WordPress / WooCommerce',method:'Floating Chat or Embedded Chat',steps:'Use a supported Custom HTML block or site-wide code integration. WordPress.com and self-hosted WordPress have different plan and permission requirements.'},
 {id:'shopify',name:'Shopify',method:'Floating Chat or Embedded Chat',steps:'Ask your store administrator to use a supported theme code or custom Liquid section. Test on an unpublished theme first.'},
 {id:'wix',name:'Wix',method:'Embedded Chat or Direct Chat Link',steps:'Use a supported HTTPS website embed element if available on your plan. Your website security settings must permit embedding. Otherwise add a button linking to your chat.'},
 {id:'squarespace',name:'Squarespace',method:'Floating Chat or Embedded Chat',steps:'Use a supported code block or code injection feature. Availability depends on your Squarespace subscription.'},
 {id:'webflow',name:'Webflow',method:'Floating Chat or Embedded Chat',steps:'Use a supported Embed element or custom code settings. Check your site or workspace plan before installation.'},
 {id:'social',name:'Facebook / Instagram',method:'Direct Chat Link',steps:'Share your chat link in a supported profile link, post or message.'},
 {id:'messaging',name:'WhatsApp / Messenger',method:'Direct Chat Link',steps:'Share your chat link in a message. This opens a separate chat page, not a native messaging integration.'}
 ]
 const help:Record<string,string>={wordpress:'https://wordpress.com/support/',shopify:'https://help.shopify.com/',wix:'https://support.wix.com/',squarespace:'https://support.squarespace.com/',webflow:'https://help.webflow.com/',social:'https://www.facebook.com/help/',messaging:'https://faq.whatsapp.com/'}
 const guide=guides.find(g=>g.id===platform)||guides[0]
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
 {title:'Embedded Chat — preview example',description:'Show chat within an authorized page. Keep the link below the frame so visitors can still open chat if your site blocks it.',code:'<iframe src="'+origin+'/embed/'+widgetId+'?layout=inline" title="Website chat" width="100%" height="500" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin"></iframe>\n<a href="'+link+'" target="_blank" rel="noopener noreferrer">Open chat in a new tab</a>'}]
 return <>
 <section className="mt-6 space-y-3 rounded-lg border p-4" aria-labelledby="chat-platform-heading">
 <h3 id="chat-platform-heading" className="font-semibold">Choose your platform</h3>
 <label htmlFor="chat-platform" className="block text-sm font-medium">Where will customers find your chat?</label>
 <select id="chat-platform" value={platform} onChange={e=>setPlatform(e.target.value)} className="w-full rounded-lg border bg-white p-2 text-sm">{guides.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select>
 <p className="text-sm"><strong>Suggested option:</strong> {guide.method}</p>
 <p className="text-sm text-slate-600">{guide.steps}</p>
 {help[guide.id]&&<a href={help[guide.id]} target="_blank" rel="noopener noreferrer" className="text-sm text-indigo-700 underline">Official platform help center</a>}
 <p className="text-sm text-slate-600">Platform support depends on your plan, permissions and website security settings. These are preliminary setup guides, not verified platform compatibility. If embedding is unavailable, use the Direct Chat Link. Do not install preview code on customer websites.</p>
 </section>
 <section className="mt-6 space-y-4 border-t pt-4" aria-label="Connect Your AI Sales Agent">
 <h3 className="font-semibold">Connect Your AI Sales Agent</h3>
 <p className="text-sm text-slate-600">Direct Chat Link: {enabled?'Enabled':'Disabled'}. Share only after your chat is ready.</p>
 <a href={link} target="_blank" rel="noopener noreferrer" className="block break-all text-sm text-indigo-700 underline">{link}</a>
 <button type="button" className="rounded border px-3 py-2 text-sm" onClick={()=>void copy(link,'Direct Chat Link')}>Copy Direct Chat Link</button>
 <p className="text-sm text-amber-800">Embedded installation examples are for development reference only. Do not install on customer websites. Live embedded conversations are not available yet.</p>
 {examples.map(item=><div key={item.title} className="space-y-2 rounded-lg border p-3"><h4 className="text-sm font-semibold">{item.title}</h4><p className="text-sm text-slate-600">{item.description}</p><pre className="whitespace-pre-wrap break-all rounded bg-slate-100 p-3 text-xs">{item.code}</pre><button type="button" className="rounded border px-3 py-2 text-sm" onClick={()=>void copy(item.code,item.title)}>Copy Installation Code</button></div>)}
 <p className="text-sm text-slate-600">Add your website address under Authorized Websites before embedding. For social media, messaging apps or websites that block embedded chat, use the Direct Chat Link instead.</p>
 <p role="status" aria-live="polite" className="text-sm text-slate-600">{copyStatus}</p>
 </section>
 </>
}
