import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attachParent} from '../web/widget-drafts/parent-controller.mjs';
import {webcrypto} from 'node:crypto';
function fixture(){
 const hostWindow=new EventTarget(),frame=new EventTarget(),sent=[],calls=[];
 let timer;
 Object.assign(hostWindow,{crypto:webcrypto,innerHeight:500,setTimeout(fn){timer=fn;return 1},clearTimeout(){timer=null}});
 const peer={postMessage(data,origin){sent.push({data,origin})}};
 frame.contentWindow=peer;
 const controller=attachParent({hostWindow,frame,widgetId:'93000000-0000-0000-0000-000000000001',embedOrigin:'https://widget.example.com',onReady:()=>calls.push('ready'),onResize:h=>calls.push(h),onFallback:()=>calls.push('fallback'),onClose:()=>calls.push('close')});
 function receive(type,extra={},origin='https://widget.example.com',source=peer){
  const e=new Event('message');Object.assign(e,{source,origin,data:{...sent[0].data,type,...extra}});hostWindow.dispatchEvent(e);
 }
 return {hostWindow,frame,sent,calls,controller,receive,expire:()=>timer?.()};
}
test('WID-P001 exact target, forged messages ignored, viewport clamp and close cleanup',()=>{
 const f=fixture();f.frame.dispatchEvent(new Event('load'));
 assert.equal(f.sent[0].origin,'https://widget.example.com');assert.match(f.sent[0].data.nonce,/^[a-f0-9]{32}$/);
 f.receive('ready',{},'https://evil.example.com');f.receive('ready',{},'https://widget.example.com',{});assert.deepEqual(f.calls,[]);
 f.receive('ready');f.expire();f.receive('resize',{height:720});f.receive('close');f.receive('resize',{height:400});
 assert.deepEqual(f.calls,['ready',468,'close']);
});
test('WID-P002 timeout and reload fall back once',()=>{
 const f=fixture();f.frame.dispatchEvent(new Event('load'));f.expire();f.receive('ready');assert.deepEqual(f.calls,['fallback']);
 const g=fixture();g.frame.dispatchEvent(new Event('load'));g.receive('ready');g.frame.dispatchEvent(new Event('load'));assert.deepEqual(g.calls,['ready','fallback']);
});
test('WID-P003 small viewport and explicit disposal',()=>{
 const f=fixture();f.frame.dispatchEvent(new Event('load'));f.receive('ready');f.hostWindow.innerHeight=200;f.receive('resize',{height:400});assert.deepEqual(f.calls,['ready','fallback']);
 const g=fixture();g.controller.dispose();g.frame.dispatchEvent(new Event('load'));g.expire();assert.deepEqual(g.sent,[]);assert.deepEqual(g.calls,[]);
});
