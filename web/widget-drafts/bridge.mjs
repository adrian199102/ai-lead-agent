import {normalizeWidgetOrigin} from './origins.mjs';
// Draft only. No session tokens, customer data or arbitrary navigation in protocol.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noncePattern=/^[a-f0-9]{32}$/;
export function createBridge({widgetId,nonce,peerOrigin,peerWindow,side}){
 if(!uuid.test(widgetId)||!noncePattern.test(nonce)||!peerWindow||normalizeWidgetOrigin(peerOrigin)!==peerOrigin||!['parent','frame'].includes(side))throw new TypeError('Invalid bridge configuration');
 let state='waiting';
 const envelope=(type,extra={})=>({protocol:'ai-sales-widget',version:1,widgetId,nonce,type,...extra});
 function receive(event){
  if(state==='closed'||!event||event.source!==peerWindow||event.origin!==peerOrigin)return null;
  const d=event.data;
  if(!d||typeof d!=='object'||Array.isArray(d)||d.protocol!=='ai-sales-widget'||d.version!==1||d.widgetId!==widgetId||d.nonce!==nonce)return null;
  const keys=['protocol','version','widgetId','nonce','type',...(d.type==='resize'?['height']:[])];
  if(Object.keys(d).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(d,k)))return null;
  if(state==='waiting'){
   if(d.type!==(side==='parent'?'ready':'init'))return null;
   state='ready';return {type:d.type};
  }
  if(side==='parent'&&d.type==='resize'&&Number.isInteger(d.height)&&d.height>=240&&d.height<=720)return {type:'resize',height:d.height};
  if(side==='parent'&&d.type==='close'){state='closed';return {type:'close'};}
  return null;
 }
 return {receive,initial:()=>envelope(side==='parent'?'init':'ready'),close:()=>{state='closed';},get state(){return state;}};
}
