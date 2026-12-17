import {frameAssets} from '@/lib/widget-preview-assets'
export const dynamic='force-dynamic'
export async function GET(_request:Request,{params}:{params:Promise<{asset:string}>}){
 const {asset}=await params
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}
 if(process.env.VERCEL_ENV!=='preview'||process.env.WIDGET_EMBED_PREVIEW_ENABLED!=='true'||!Object.prototype.hasOwnProperty.call(frameAssets,asset))return new Response('Not found',{status:404,headers})
 const launcherAssets=['bootstrap.js','preview-launcher.mjs','embedded-launcher.mjs','parent-controller.mjs','bridge.mjs','origins.mjs']
 const publicModule=launcherAssets.includes(asset)
 return new Response(frameAssets[asset],{headers:{...headers,...(publicModule?{'Access-Control-Allow-Origin':'*','Cross-Origin-Resource-Policy':'cross-origin'}:{}),'Content-Type':'text/javascript; charset=utf-8'}})
}
