import {normalizeWidgetOrigins,widgetFrameAncestors} from './widget-origins';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Server-only rendering contract. The nonce must come from a cryptographic RNG.
export function renderFrameShell({widgetId,allowedOrigins,nonce}:{widgetId:string;allowedOrigins:unknown;nonce:string}){
 const origins=normalizeWidgetOrigins(allowedOrigins);
 if(!uuid.test(widgetId)||!origins?.length||typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce))throw new TypeError('Invalid frame shell policy');
 const config=JSON.stringify({widgetId,allowedOrigins:origins}).replace(/</g,'\\u003c');
 const csp=[widgetFrameAncestors(origins),"default-src 'none'","connect-src 'self'","script-src 'nonce-"+nonce+"' 'strict-dynamic'","base-uri 'none'","form-action 'none'","object-src 'none'"].join('; ');
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Website chat</title><body><main><p id="widget-status" role="status">Connecting to chat…</p><button id="widget-close" type="button" disabled>Close</button></main><script type="application/json" id="widget-config">'+config+'</script><script type="module" nonce="'+nonce+'" src="/widget-preview/frame-entry.mjs"></script></body></html>';
 return {html,headers:{'Content-Security-Policy':csp,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}};
}
