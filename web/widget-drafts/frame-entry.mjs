import {attachFrame} from './frame-controller.mjs';
// No conversation admission in this shell. Serve only through preview-gated asset route.
export function startFrame(hostWindow,doc){
 const status=doc.getElementById('widget-status'),button=doc.getElementById('widget-close'),config=doc.getElementById('widget-config');
 if(!status||!button||!config)return null;
 let controller;
 try{
  const {widgetId,allowedOrigins}=JSON.parse(config.textContent);
  controller=attachFrame({hostWindow,widgetId,allowedOrigins,onReady(){status.textContent='Secure connection established. Chat integration is being prepared.';button.disabled=false;controller.resize(360);}});
 }catch{}
 if(!controller){status.textContent='Embedding unavailable';return null;}
 function close(){controller.close();dispose();}
 function dispose(){controller.dispose();button.removeEventListener('click',close);hostWindow.removeEventListener('pagehide',dispose);}
 button.addEventListener('click',close);hostWindow.addEventListener('pagehide',dispose,{once:true});
 return {dispose};
}
if(typeof window!=='undefined'&&typeof document!=='undefined')startFrame(window,document);
