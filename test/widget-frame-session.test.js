import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameSession} from '../web/widget-drafts/frame-session.mjs';

const id='93000000-0000-0000-0000-000000000001';
const consent={method:'email',contact:'qa@example.invalid',consent:true,contactConsent:true};
const token='b'.repeat(64);
const ok=data=>({ok:true,json:async()=>data});

test('no session without both permissions and valid contact, no send before start',async()=>{
  let calls=0;
  const chat=createFrameSession(id,async()=>{calls++});
  for(const change of [{consent:false},{contactConsent:'true'},{method:'sms'},{contact:'bad'}])
    await assert.rejects(chat.start({...consent,...change}));
  await assert.rejects(chat.send('hello'));
  assert.equal(calls,0);
  assert.throws(()=>createFrameSession('../bad'));
});

test('fixed widget, isolated memory, no cookies, duplicate start or automatic retry',async()=>{
  const calls=[];
  const chat=createFrameSession(id,async(path,options)=>{
    calls.push([path,options]);
    if(calls.length===1)return ok({token});
    if(calls.length===2)throw new Error(token);
    return ok({result:{out_reply:'Welcome'},secret:token});
  });
  assert.equal(await chat.start({...consent,widget_id:'other',token:'other'}),undefined);
  await assert.rejects(chat.start(consent));
  await assert.rejects(chat.send('hello'),{message:'Chat unavailable'});
  assert.equal(calls.length,2);
  await assert.rejects(chat.send('changed'));
  assert.equal(await chat.send('hello'),'Welcome');
  assert.equal(calls.length,3);
  for(const [path,o] of calls){
    assert.equal(o.credentials,'omit');
    assert.equal(o.mode,'same-origin');
    assert.equal(o.redirect,'error');
    assert.equal(o.cache,'no-store');
    assert.equal(JSON.parse(o.body).widget_id,id);
    assert.equal(path,'/api/public-chat/'+(o===calls[0][1]?'session':'message'));
  }
  assert.equal(calls[1][1].body,calls[2][1].body);
  assert.equal(JSON.parse(calls[2][1].body).token,token);
  assert.ok(!JSON.stringify(chat).includes(token));
  await chat.send('hello');
  assert.notEqual(JSON.parse(calls[3][1].body).event_key,JSON.parse(calls[2][1].body).event_key);
});

test('one in-flight turn, disposal suppresses late responses',async()=>{
  let finish,signal;
  const chat=createFrameSession(id,async(path,o)=>{
    if(path.endsWith('session'))return ok({token});
    signal=o.signal;
    return new Promise(resolve=>{finish=resolve});
  });
  await chat.start({...consent,method:'phone',contact:'+639000000000'});
  const first=chat.send('hello');
  await assert.rejects(chat.send('again'));
  chat.dispose();
  assert.equal(signal.aborted,true);
  finish(ok({result:{out_reply:'late'}}));
  await assert.rejects(first);
  await assert.rejects(chat.start(consent));
});

test('malformed token rejected and expired session cannot send again',async()=>{
  await assert.rejects(createFrameSession(id,async()=>ok({token:'bad'})).start(consent));
  let count=0;
  const chat=createFrameSession(id,async()=>++count===1?ok({token}):{ok:false,status:401});
  await chat.start(consent);
  await assert.rejects(chat.send('x'.repeat(4001)));
  await assert.rejects(chat.send('test'));
  await assert.rejects(chat.send('test'));
  assert.equal(count,2);
});

import {mountChat} from '../web/widget-drafts/frame-entry.mjs';

test('consent gates the form and the transcript uses plain text only',async()=>{
  const nodes=[];
  const doc={createElement(tag){
    const el={tag,append(){},replaceChildren(){},checkValidity:()=>true,setAttribute(){},focus(){}};
    nodes.push(el);
    return el;
  }};
  const status={},calls=[];
  const fake={start:async x=>calls.push(x),send:async text=>{calls.push(text);return '<b>reply</b>'}};
  mountChat(doc,doc.createElement('section'),status,fake,()=>false);
  const [contact,consent,permission]=nodes.filter(n=>n.tag==='input');
  contact.value='qa@example.invalid';
  nodes.find(n=>n.tag==='select').value='email';
  const start=nodes.find(n=>n.tag==='button');
  consent.checked=true;
  await start.onclick();
  assert.equal(calls.length,0);
  permission.checked=true;
  await start.onclick();
  assert.equal(calls[0].contactConsent,true);
  const input=nodes.find(n=>n.tag==='textarea');
  input.value='<img>';
  await nodes.find(n=>n.textContent==='Send message').onclick();
  assert.equal(calls[1],'<img>');
  assert.ok(nodes.some(n=>n.textContent==='<b>reply</b>'));
  assert.ok(nodes.some(n=>n.textContent==='<img>'));
  assert.ok(!nodes.some(n=>n.tag==='p' && /^(You|Assistant): /.test(n.textContent)));
  assert.equal(input.value,'');
});
