import {adminClient,uuid} from '@/lib/website-chat'
import {embedPolicy} from '@/lib/widget-embed-policy'
export const dynamic='force-dynamic'
export const runtime='nodejs'
export async function GET(_request:Request,{params}:{params:Promise<{widgetId:string}>}){
 const {widgetId}=await params
 const deny=embedPolicy(null,widgetId)
 const respond=(body:string,status:number,headers:Record<string,string>)=>new Response(body,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}})
 if(process.env.WIDGET_EMBED_PREVIEW_ENABLED!=='true'||!uuid.test(widgetId))return respond('Embedding unavailable',404,deny.headers as Record<string,string>)
 try{
  const {data,error}=await adminClient().rpc('get_widget_embed_policy',{p_widget_id:widgetId}).maybeSingle()
  if(error)return respond('Embedding unavailable',503,deny.headers as Record<string,string>)
  const policy=embedPolicy(data,widgetId)
  if(!policy.allowed)return respond('Embedding unavailable',404,deny.headers as Record<string,string>)
  // Initial shell only. Do not load chat sessions or customer data in this document.
  return respond('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Website chat</title><body><main><p>Embedded chat is being prepared.</p><a target="_blank" rel="noopener noreferrer" href="/chat/'+widgetId+'">Open hosted chat</a></main></body></html>',200,policy.headers as Record<string,string>)
 }catch{return respond('Embedding unavailable',503,deny.headers as Record<string,string>)}
}
