import {normalizeWidgetOrigins,widgetFrameAncestors} from './widget-origins';
export function renderDirectFrameShell({widgetId,allowedOrigins}:{widgetId:string;allowedOrigins:string[]}){
 if(typeof widgetId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(widgetId))throw new TypeError('Invalid widget');
 const origins=normalizeWidgetOrigins(allowedOrigins);
 if(!origins?.length)throw new TypeError('Invalid origins');
 return {headers:{'Content-Security-Policy':widgetFrameAncestors(origins)+"; default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'},html:'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Website chat</title><main><h1>Website chat</h1><p>Chat integration is being prepared.</p><a href="/chat/'+widgetId+'" target="_blank" rel="noopener noreferrer">Open chat in a new tab</a></main></html>'};
}
