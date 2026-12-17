import {frameAssets} from '@/lib/widget-preview-assets'
export const dynamic='force-dynamic'
export async function GET(_request:Request,{params}:{params:Promise<{asset:string}>}){
 const {asset}=await params
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}
 if(process.env.VERCEL_ENV!=='preview'||process.env.WIDGET_EMBED_PREVIEW_ENABLED!=='true'||!Object.prototype.hasOwnProperty.call(frameAssets,asset))return new Response('Not found',{status:404,headers})
 return new Response(frameAssets[asset],{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}})
}
