import {normalizeWidgetOrigin,widgetFrameAncestors} from './origins.mjs';
// Input must originate from a server-side lookup by widget ID, never request parameters.
export function embedPolicy(widget, requestedId) {
 const deny={allowed:false,headers:{'Content-Security-Policy':"frame-ancestors 'none'",'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'}};
 if(!widget||widget.id!==requestedId||widget.enabled!==true||!Array.isArray(widget.allowed_origins))return deny;
 const policy=widgetFrameAncestors(widget.allowed_origins);
 if(policy==="frame-ancestors 'none'")return deny;
 return {allowed:true,headers:{'Content-Security-Policy':policy,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}};
}
export function admitsParent(widget,requestedId,parentOrigin){
 const policy=embedPolicy(widget,requestedId);
 const origin=normalizeWidgetOrigin(parentOrigin);
 return policy.allowed&&origin!==null&&widget.allowed_origins.some(x=>normalizeWidgetOrigin(x)===origin);
}
