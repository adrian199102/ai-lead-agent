import {normalizeWidgetOrigins,widgetFrameAncestors} from './widget-origins'
type EmbedPolicy = {allowed:false;headers:Record<string,string>} | {allowed:true;origins:string[];headers:Record<string,string>}
export function embedPolicy(widget:unknown,requestedId:string):EmbedPolicy{
 const deny:EmbedPolicy={allowed:false,headers:{'Content-Security-Policy':"frame-ancestors 'none'",'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'}}
 if(!widget||typeof widget!=='object')return deny
 const w=widget as {id?:unknown;enabled?:unknown;allowed_origins?:unknown}
 if(w.id!==requestedId||w.enabled!==true)return deny
 const origins=normalizeWidgetOrigins(w.allowed_origins)
 if(!origins?.length)return deny
 const policy=widgetFrameAncestors(origins)
 if(policy==="frame-ancestors 'none'")return deny
 return {allowed:true,origins,headers:{'Content-Security-Policy':policy,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}}
}
