import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {mountEmbeddedLauncher} from '../web/widget-drafts/embedded-launcher.mjs';
const widgetId='93000000-0000-0000-0000-000000000001',embedOrigin='https://widget.example.com';
function fixture(origin='https://shop.example.com'){
 let timer=null;
 const hostWindow=Object.assign(new EventTarget(),{location:{origin},crypto:webcrypto,innerHeight:600,setTimeout(fn){timer=fn;return 1},clearTimeout(){timer=null}});
 class Element extends EventTarget{
  constructor(tag){super();this.tag=tag;this.children=[];this.attrs={};this.style={};this.ownerDocument=doc;}
  append(...nodes){for(const n of nodes){n.parentNode=this;this.children.push(n);}}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(n=>n!==this);}
  setAttribute(k,v){this.attrs[k]=v;}
  focus(){this.focused=true;}
 }
 const doc={createElement(tag){const e=new Element(tag);if(tag==='iframe')e.contentWindow={postMessage(){}};return e;}};
 const root=new Element('root');
 return {root,hostWindow,expire:()=>timer?.(),mount:()=>mountEmbeddedLauncher({hostWindow,root,widgetId,embedOrigin})};
}
test('WID-L001 cross-origin sandbox and persistent hosted fallback',()=>{
 const f=fixture();const c=f.mount();const [button,link,panel,status]=f.root.children;
 assert.equal(link.href,embedOrigin+'/chat/'+widgetId);assert.equal(link.rel,'noopener noreferrer');
 button.dispatchEvent(new Event('click'));const frame=panel.children[0];
 assert.equal(frame.src,embedOrigin+'/embed/'+widgetId);assert.equal(frame.attrs.sandbox,'allow-scripts allow-same-origin');
 assert.equal(button.attrs['aria-expanded'],'true');f.expire();
 assert.equal(panel.children.length,0);assert.equal(panel.hidden,true);assert.equal(button.focused,true);assert.match(status.textContent,/unavailable/);assert.equal(f.root.children.includes(link),true);
 c.dispose();assert.equal(f.root.children.length,0);
});
test('WID-L002 close clears pending state and same-origin embedding is rejected',()=>{
 const f=fixture();f.mount();const [button,,panel,status]=f.root.children;
 button.dispatchEvent(new Event('click'));button.dispatchEvent(new Event('click'));f.expire();
 assert.equal(status.textContent,'');assert.equal(panel.hidden,true);assert.equal(button.attrs['aria-expanded'],'false');
 assert.throws(()=>fixture(embedOrigin).mount());
});
