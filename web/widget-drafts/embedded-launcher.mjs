import {attachParent} from './parent-controller.mjs';
import {normalizeWidgetOrigin} from './origins.mjs';
// Draft only; caller supplies trusted script origin and a mounted shadow root.
export function mountEmbeddedLauncher({hostWindow,root,widgetId,embedOrigin}){
 if(normalizeWidgetOrigin(embedOrigin)!==embedOrigin||hostWindow.location.origin===embedOrigin||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(widgetId))throw new TypeError('Invalid widget');
 const doc=root.ownerDocument,button=doc.createElement('button'),link=doc.createElement('a'),panel=doc.createElement('section'),status=doc.createElement('p');
 button.type='button';button.textContent='Chat with us';button.setAttribute('aria-expanded','false');
 link.href=new URL('/chat/'+widgetId,embedOrigin).href;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open chat in a new tab';
 panel.hidden=true;panel.setAttribute('aria-label','Website chat');status.setAttribute('role','status');
 root.append(button,link,panel,status);
 let controller=null,frame=null,disposed=false;
 function close(restoreFocus=true){
  controller?.dispose();controller=null;frame?.remove();frame=null;panel.hidden=true;button.setAttribute('aria-expanded','false');if(restoreFocus)button.focus();
 }
 function fallback(){close();status.textContent='Embedded chat is unavailable. Use the chat link to continue.';}
 function open(){
  if(disposed)return;if(frame){close();status.textContent='';return;}
  status.textContent='Connecting to chat…';panel.hidden=false;button.setAttribute('aria-expanded','true');
  frame=doc.createElement('iframe');frame.title='Customer support and sales chat';frame.referrerPolicy='no-referrer';frame.setAttribute('sandbox','allow-scripts allow-same-origin');frame.style.width='min(380px, calc(100vw - 32px))';frame.style.height='min(480px, calc(100dvh - 32px))';frame.style.border='0';
  // Set destination before insertion to avoid an initial blank-document load.
  frame.src=new URL('/embed/'+widgetId,embedOrigin).href;
  panel.append(frame);
  try{controller=attachParent({hostWindow,frame,widgetId,embedOrigin,onReady(){status.textContent='';},onResize(h){if(frame)frame.style.height=h+'px';},onFallback:fallback,onClose(){close();status.textContent='';}});}catch{fallback();}
 }
 function key(event){if(event.key==='Escape'&&frame){close();status.textContent='';}}
 button.addEventListener('click',open);root.addEventListener('keydown',key);
 return {dispose(){if(disposed)return;disposed=true;close(false);button.removeEventListener('click',open);root.removeEventListener('keydown',key);button.remove();link.remove();panel.remove();status.remove();}};
}
