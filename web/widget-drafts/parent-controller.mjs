import {createBridge} from './bridge.mjs';
// Draft controller. Caller owns iframe creation and accessible hosted-link fallback.
export function attachParent({hostWindow,frame,widgetId,embedOrigin,onReady,onResize,onFallback,onClose,timeoutMs=5000}){
 const peer=frame.contentWindow;
 const nonce=Array.from(hostWindow.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 const bridge=createBridge({widgetId,nonce,peerOrigin:embedOrigin,peerWindow:peer,side:'parent'});
 let stopped=false, timer;
 function dispose(){
  if(stopped)return;stopped=true;bridge.close();
  hostWindow.clearTimeout(timer);
  hostWindow.removeEventListener('message',receive);
  frame.removeEventListener('load',load);
 }
 function fallback(){if(stopped)return;dispose();onFallback();}
 function receive(event){
  const message=bridge.receive(event);if(!message||stopped)return;
  if(message.type==='ready'){hostWindow.clearTimeout(timer);onReady();}
  if(message.type==='resize'){
   const available=Math.max(0,Math.floor(hostWindow.visualViewport?.height??hostWindow.innerHeight)-32);
   if(available<240){fallback();return;}
   onResize(Math.min(message.height,available));
  }
  if(message.type==='close'){dispose();onClose();}
 }
 function load(){
  if(stopped)return;
  if(bridge.state!=='waiting'||frame.contentWindow!==peer){fallback();return;}
  try{peer.postMessage(bridge.initial(),embedOrigin);}catch{fallback();}
 }
 hostWindow.addEventListener('message',receive);
 frame.addEventListener('load',load);
 timer=hostWindow.setTimeout(fallback,timeoutMs);
 return {dispose};
}
