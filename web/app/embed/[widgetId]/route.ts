import {adminClient,uuid} from '@/lib/website-chat'
import {embedPolicy} from '@/lib/widget-embed-policy'
import {randomBytes} from 'node:crypto'
import {renderFrameShell} from '@/lib/widget-frame-shell'
export const dynamic='force-dynamic'
export const runtime='nodejs'
export async function GET(_request:Request,{params}:{params:Promise<{widgetId:string}>}){
 const {widgetId}=await params
 const deny=embedPolicy(null,widgetId)
 const respond=(body:string,status:number,headers:Record<string,string>)=>new Response(body,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}})
 if(process.env.INTELLIGENT_CONVERSATION_ENABLED!=='true'||process.env.VERCEL_ENV!=='preview'||process.env.WIDGET_EMBED_PREVIEW_ENABLED!=='true'||widgetId!==process.env.WIDGET_EMBED_QA_WIDGET_ID||!uuid.test(widgetId))return respond('Embedding unavailable',404,deny.headers as Record<string,string>)
 try{
  const {data,error}=await adminClient().rpc('get_widget_embed_policy',{p_widget_id:widgetId}).maybeSingle()
  if(error)return respond('Embedding unavailable',503,deny.headers as Record<string,string>)
  const policy=embedPolicy(data,widgetId)
  if(!policy.allowed)return respond('Embedding unavailable',404,deny.headers as Record<string,string>)
  const shell=renderFrameShell({widgetId,allowedOrigins:policy.origins,inline:new URL(_request.url).searchParams.get('layout')==='inline',nonce:randomBytes(16).toString('hex')})
  return respond(shell.html,200,shell.headers)
 }catch{return respond('Embedding unavailable',503,deny.headers as Record<string,string>)}
}
