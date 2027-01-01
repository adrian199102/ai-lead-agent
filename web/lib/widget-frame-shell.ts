import {normalizeWidgetOrigins,widgetFrameAncestors} from './widget-origins';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Server-only rendering contract. The nonce must come from a cryptographic RNG.
export function renderFrameShell({widgetId,allowedOrigins,nonce,inline=false}:{widgetId:string;allowedOrigins:unknown;nonce:string;inline?:boolean}){
 const origins=normalizeWidgetOrigins(allowedOrigins);
 if(!uuid.test(widgetId)||!origins?.length||typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce))throw new TypeError('Invalid frame shell policy');
 const config=JSON.stringify({widgetId,allowedOrigins:origins,...(inline?{inline:true}:{})}).replace(/</g,'\\u003c');
 const csp=[widgetFrameAncestors(origins),"default-src 'none'","connect-src 'self'","style-src 'nonce-"+nonce+"'","script-src 'nonce-"+nonce+"' 'strict-dynamic'","base-uri 'none'","form-action 'none'","object-src 'none'"].join('; ');
 const styles=`*{box-sizing:border-box}
body{margin:0;background:#f5f8fa;color:#183342;font:14px/1.45 system-ui,sans-serif}
main{height:100dvh;display:flex;flex-direction:column}
header{padding:14px 16px;background:#104b48;color:white;font-size:17px;font-weight:650}
header small{display:block;font-size:12px;color:#c1ebe4;font-weight:400}
button,select,input,textarea{font:inherit;color:inherit}
button{cursor:pointer;border:0;border-radius:12px;min-height:44px;background:#08695e;color:white;font-weight:650;padding:8px 14px}
button:hover{background:#07544c}
button:disabled{opacity:.7}
:focus-visible{outline:3px solid #248acc;outline-offset:2px}
#widget-close{position:absolute;right:10px;top:10px;background:#ffffff20}
#widget-status{margin:0;padding:10px 16px;color:#37586a;font-size:13px;background:#e6f3f1}
#widget-status:empty,br{display:none}
section{display:flex;flex-direction:column;gap:10px;padding:14px 16px;overflow:auto;flex:1}
label{display:grid;gap:4px;font-weight:600;font-size:13px}
label:has(input[type=checkbox]){display:flex;gap:9px;align-items:flex-start;font-weight:400;cursor:pointer}
input[type=checkbox]{width:18px;height:18px;margin:1px 0;flex:none;accent-color:#08695e}
select,textarea,input:not([type=checkbox]){width:100%;min-width:0;padding:9px;font-size:16px;border:1px solid #acbfc8;background:white;border-radius:10px}
textarea{resize:none}
[role=log]{flex:1;min-height:72px;overflow:auto;padding:2px 4px;overscroll-behavior:contain}
article{max-width:89%;margin:0 0 12px}
article p{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:10px 12px;background:white;border-radius:14px 14px 14px 3px;box-shadow:0 1px 3px #16344518}
article.visitor{margin-right:auto;text-align:left}
article.assistant{margin-left:auto;text-align:right}
.assistant p{text-align:left;border-radius:14px 14px 3px 14px}
.visitor p{text-align:left;background:#08695e;color:white;border-radius:14px 14px 14px 3px}
time{font-size:11px;color:#516978;padding:0 4px}
.typing:after{content:"•••";letter-spacing:3px;margin-left:8px}
@media(prefers-reduced-motion:no-preference){.typing:after{animation:pulse .7s alternate infinite}@keyframes pulse{to{opacity:.25}}}
@media(max-height:390px){header small{display:none}header{padding:10px 16px}#widget-close{top:1px}section{gap:6px;padding:8px 12px}textarea{height:42px}}`;
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Website chat</title><style nonce="'+nonce+'">'+styles+'</style><body><main><header>Website chat<small>AI sales assistant</small></header><p id="widget-status" role="status">Connecting to chat…</p><button id="widget-close" type="button" disabled>Close</button></main><script type="application/json" id="widget-config">'+config+'</script><script type="module" nonce="'+nonce+'" src="/widget-preview/frame-entry.mjs"></script></body></html>';
 return {html,headers:{'Content-Security-Policy':csp,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}};
}
