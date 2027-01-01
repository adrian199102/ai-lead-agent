import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attachFrame} from '../web/widget-drafts/frame-controller.mjs';
const widgetId='93000000-0000-0000-0000-000000000001',origin='https://shop.example.com';
function fixture(allowedOrigins=[origin]){
 const hostWindow=new EventTarget(),sent=[],ready=[];
 const peer={postMessage(data,target){sent.push({data,target});}};
 hostWindow.parent=peer;
 const controller=attachFrame({hostWindow,widgetId,allowedOrigins,onReady:()=>ready.push(true)});
 function init(overrides={},from=origin,source=peer){
  const e=new Event('message');Object.assign(e,{source,origin:from,data:{protocol:'ai-sales-widget',version:1,widgetId,nonce:'a'.repeat(32),type:'init',...overrides}});hostWindow.dispatchEvent(e);
 }
 return {controller,init,sent,ready};
}
test('WID-F001 only authorized actual parent can initialize',()=>{
 const f=fixture();
 f.init({},'https://evil.example.com');f.init({},origin,{});f.init({nonce:'bad'});f.init({widgetId:'other'});f.init({token:'unexpected'});
 assert.equal(f.sent.length,0);assert.equal(f.controller.resize(400),false);
 f.init();assert.equal(f.sent[0].target,origin);assert.equal(f.sent[0].data.type,'ready');assert.equal(f.ready.length,1);
 f.init({nonce:'b'.repeat(32)});assert.equal(f.sent.length,1);
});
test('WID-F002 bounded resize and terminal close',()=>{
 const f=fixture();f.init();
 for(const h of [239,721,400.5,'400'])assert.equal(f.controller.resize(h),false);
 assert.equal(f.controller.resize(400),true);assert.equal(f.sent[1].data.height,400);
 f.controller.close();assert.equal(f.sent[2].data.type,'close');assert.equal(f.controller.resize(400),false);f.init();assert.equal(f.sent.length,3);
});
test('WID-F003 empty or invalid policy fails closed',()=>{
 for(const origins of [[],['*'],[origin,'http://evil.example.com']])assert.equal(fixture(origins).controller,null);
});
