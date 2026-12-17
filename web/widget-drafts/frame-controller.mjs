import {createBridge} from './bridge.mjs';
import {normalizeWidgetOrigins} from './origins.mjs';
// allowedOrigins must be injected from server-side policy, not URL parameters.
export function attachFrame({hostWindow,widgetId,allowedOrigins,onReady=()=>{}}){
 const origins=normalizeWidgetOrigins(allowedOrigins);
 if(!origins?.length||hostWindow.parent===hostWindow)return null;
 const peer=hostWindow.parent;
 let bridge=null,origin=null,identity=null,closed=false;
 function dispose(){if(closed)return;closed=true;bridge?.close();hostWindow.removeEventListener('message',receive);}
 function send(type,extra={}){if(closed||bridge?.state!=='ready')return false;try{peer.postMessage({...identity,type,...extra},origin);return true;}catch{dispose();return false;}}
 function receive(event){
  if(closed||bridge||event.source!==peer||!origins.includes(event.origin))return;
  const d=event.data;
  if(!d||typeof d.nonce!=='string'||!/^[a-f0-9]{32}$/.test(d.nonce))return;
  let candidate;
  try{candidate=createBridge({widgetId,nonce:d.nonce,peerOrigin:event.origin,peerWindow:peer,side:'frame'});}catch{return;}
  if(candidate.receive(event)?.type!=='init')return;
  bridge=candidate;origin=event.origin;identity=bridge.initial();
  if(send('ready'))onReady();
 }
 hostWindow.addEventListener('message',receive);
 return {resize(height){return Number.isInteger(height)&&height>=240&&height<=720&&send('resize',{height});},close(){send('close');dispose();},dispose};
}
