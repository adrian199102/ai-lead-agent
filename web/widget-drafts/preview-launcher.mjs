import {mountEmbeddedLauncher} from './embedded-launcher.mjs';
import {normalizeWidgetOrigin} from './origins.mjs';
// Explicit module entry: script element supplied by classic bootstrap, never inferred from currentScript in a module.
export function mountPreview({hostWindow,doc,script}){
 const widgetId=script?.getAttribute('data-widget-id');
 if(typeof widgetId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(widgetId))return null;
 let origin;try{origin=new URL(script.src).origin;}catch{return null;}
 if(normalizeWidgetOrigin(origin)!==origin||origin===hostWindow.location.origin||!doc.body)return null;
 const key='ai-sales-launcher-'+widgetId.toLowerCase();
 if(doc.getElementById(key))return null;
 const host=doc.createElement('div');host.id=key;
 const fallback=doc.createElement('a');fallback.href=new URL('/chat/'+widgetId,origin).href;fallback.target='_blank';fallback.rel='noopener noreferrer';fallback.textContent='Chat with us';
 host.append(fallback);doc.body.append(host);
 if(!host.attachShadow)return {dispose(){host.remove();}};
 try{
  const root=host.attachShadow({mode:'closed'});
  const style=doc.createElement('style');style.textContent=':host{all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483000;font:16px system-ui,sans-serif}button,a{display:inline-flex;align-items:center;min-height:44px;padding:0 12px;background:#174d45;color:white;border:0;border-radius:12px;margin:4px}section{background:white;color:#111}section[hidden]{display:none}p{background:white;color:#111}';
  root.append(style);
  const controller=mountEmbeddedLauncher({hostWindow,root,widgetId,embedOrigin:origin});
  return {dispose(){controller.dispose();host.remove();}};
 }catch{
  // A failed shadow mount may hide light DOM; replace the host with a plain link.
  host.remove();fallback.id=key;doc.body.append(fallback);return {dispose(){fallback.remove();}};
 }
}
