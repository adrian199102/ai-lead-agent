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
  const style=doc.createElement('style');style.textContent=`:host{all:initial;position:fixed;right:12px;bottom:12px;z-index:2147483000;font:14px system-ui,sans-serif;display:flex;align-items:center;justify-content:flex-end;gap:6px;max-width:calc(100vw - 24px)}
button,a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 14px;background:#104b48;color:white;border:0;border-radius:24px;font:600 14px system-ui;cursor:pointer;box-shadow:0 4px 16px #11353626}
a{background:white;color:#104b48;font-size:12px}
section,p{position:absolute;bottom:54px;right:0;overflow:hidden;background:white;color:#183342;border-radius:18px;box-shadow:0 10px 48px #09283235}
section[hidden],p:empty{display:none}
iframe{display:block;max-height:calc(100vh - 80px);max-height:calc(100dvh - 80px)}
p{margin:0;padding:14px;width:min(250px,70vw)}
@media(max-width:360px){button,a{padding:0 8px;font-size:12px}}`;
  root.append(style);
  const controller=mountEmbeddedLauncher({hostWindow,root,widgetId,embedOrigin:origin});
  return {dispose(){controller.dispose();host.remove();}};
 }catch{
  // A failed shadow mount may hide light DOM; replace the host with a plain link.
  host.remove();fallback.id=key;doc.body.append(fallback);return {dispose(){fallback.remove();}};
 }
}
