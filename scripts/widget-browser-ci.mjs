import {chromium,firefox,webkit} from 'playwright';
import https from 'node:https';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {renderDirectFrameShell} from '../web/widget-drafts/direct-frame-shell.mjs';
import {renderFrameShell} from '../web/widget-drafts/frame-shell.mjs';
const id='93000000-0000-4000-8000-000000000001';
const origin='https://widget.example.test:9443',allowed='https://widget-qa.example.test:8443';
const tls={key:readFileSync(process.env.QA_TLS_KEY_FILE),cert:readFileSync(process.env.QA_TLS_CERT_FILE)};
const assets=new Set(['bootstrap.js','preview-launcher.mjs','embedded-launcher.mjs','parent-controller.mjs','bridge.mjs','origins.mjs','frame-controller.mjs','frame-entry.mjs','frame-session.mjs']);
const servers=[];
async function serve(port,handler){const s=https.createServer(tls,handler);servers.push(s);await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(port,'127.0.0.1',resolve)});}
try{
 await serve(9443,(req,res)=>{
  if(req.url==='/direct/'+id){const shell=renderDirectFrameShell({widgetId:id,allowedOrigins:[allowed]});res.writeHead(200,{'Content-Type':'text/html',...shell.headers});res.end(shell.html);return;}
  if(req.url==='/embed/'+id||req.url==='/embed/'+id+'?layout=inline'){const shell=renderFrameShell({inline:req.url.endsWith('?layout=inline'),widgetId:id,allowedOrigins:[allowed],nonce:'1234567890abcdef1234567890abcdef'});res.writeHead(200,{'Content-Type':'text/html',...shell.headers});res.end(shell.html);return;}
  const name=req.url?.split('/').pop();
  if(req.url==='/widget-preview/'+name&&assets.has(name)){res.writeHead(200,{'Content-Type':'text/javascript',...(name==='frame-session.mjs'?{}:{'Access-Control-Allow-Origin':'*'})});res.end(readFileSync(new URL('../web/widget-drafts/'+name,import.meta.url)));return;}
  res.writeHead(404);res.end();
 });
 for(const port of [8443,8444])await serve(port,(req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});if(req.url==='/inline'){res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><iframe style="display:block;box-sizing:border-box;max-width:100%" title="Website chat" width="100%" height="500" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin" src="'+origin+'/embed/'+id+'?layout=inline"></iframe><a href="'+origin+'/chat/'+id+'" rel="noopener noreferrer" target="_blank">Open chat in a new tab</a>');return;}if(req.url==='/direct'){res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><iframe style="display:block;box-sizing:border-box;max-width:100%" title="Direct chat" src="'+origin+'/direct/'+id+'" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>');return;}res.end('<!doctype html><meta name="viewport" content="width=device-width"><a href="'+origin+'/chat/'+id+'">Hosted fallback</a><script async src="'+origin+'/widget-preview/bootstrap.js" data-widget-id="'+id+'"></script>');});
 const engine=process.env.QA_BROWSER??'chromium';
 const profile=engine==='firefox'?mkdtempSync(join(tmpdir(),'widget-firefox-')):null;
 let browser;
 if(profile){
  execFileSync('certutil',['-N','--empty-password','-d','sql:'+profile]);
  execFileSync('certutil',['-A','-d','sql:'+profile,'-n','widget-qa','-t','C,,','-i',process.env.QA_TLS_CA_FILE]);
  browser=await firefox.launchPersistentContext(profile,{viewport:{width:390,height:844}});
 }else browser=await ({chromium,webkit}[engine]).launch();
 try{
  const page=profile?await browser.newPage():await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(allowed);
  await page.waitForSelector('#ai-sales-launcher-'+id);
  // Closed shadow roots are intentionally opaque to page selectors. Keyboard reaches launcher.
  await page.keyboard.press('Tab');await page.keyboard.press('Tab');await page.keyboard.press('Enter');
  const frame=await page.waitForEvent('framenavigated',{predicate:f=>f.url()===origin+'/embed/'+id,timeout:10000}).catch(()=>page.frames().find(f=>f.url()===origin+'/embed/'+id));
  assert.ok(frame,'authorized iframe navigated');
  await frame.getByRole('combobox',{name:'Preferred contact method'}).waitFor({timeout:10000});
  const sessions=[], messages=[], token='a'.repeat(64);
  await page.route(origin+'/api/public-chat/**',async route=>{
   const request=route.request();
   const session=request.url()===origin+'/api/public-chat/session';
   const calls=session?sessions:messages;
   calls.push({url:request.url(),method:request.method(),body:request.postDataJSON()});
   if(session)return route.fulfill({json:{token}});
   if(messages.length===1)return route.fulfill({status:503,json:{}});
   return route.fulfill({json:{result:{out_reply:'QA reply <b>text</b>'}}});
  });
  const start=frame.getByRole('button',{name:'Start chat'});
  await frame.getByLabel('Contact details').fill('qa@example.test');
  await frame.getByLabel('I agree to share').check();
  await start.click();
  await frame.getByText('Enter your contact details and confirm both permissions.').waitFor({timeout:5000});
  assert.equal(sessions.length,0);
  await frame.getByLabel('I agree to be contacted').check();
  await start.click();
  const input=frame.getByLabel('Your message');
  await input.fill('QA inquiry',{timeout:5000});
  assert.deepEqual(sessions,[{url:origin+'/api/public-chat/session',method:'POST',body:{
   widget_id:id,contact_method:'email',contact_detail:'qa@example.test',contact_consent:true
  }}]);
  await frame.getByRole('button',{name:'Send message'}).click();
  const retry=frame.getByRole('button',{name:'Retry message'});
  await retry.waitFor({timeout:5000});
  assert.equal(await input.isEditable(),false);
  assert.equal(await input.inputValue(),'QA inquiry');
  await retry.click();
  const log=frame.getByRole('log');
  await log.getByText('QA reply <b>text</b>',{exact:true}).waitFor({timeout:5000});
  assert.equal(await log.locator('article.visitor').evaluate(el=>getComputedStyle(el).textAlign),'left');
  assert.equal(await log.locator('article.assistant').evaluate(el=>getComputedStyle(el).textAlign),'right');
  assert.equal(await log.locator('p').count(),2);
  assert.equal(await input.isEditable(),true);
  assert.equal(await input.inputValue(),'');
  assert.equal(messages.length,2);
  assert.deepEqual(messages[1],messages[0]);
  const {event_key}=messages[0].body;
  assert.match(event_key,/^[a-f0-9-]{36}$/i);
  assert.deepEqual(messages[0],{url:origin+'/api/public-chat/message',method:'POST',
   body:{widget_id:id,token,event_key,message:'QA inquiry'}});
  console.log(engine+' consent, simulated delivery failure and retry PASS');
  await page.setViewportSize({width:320,height:480});
  await input.fill('We use Salesforce.');
  await frame.getByRole('button',{name:'Send message'}).click();
  await log.locator('time').nth(3).waitFor({state:'attached',timeout:5000});
  assert.equal(sessions.length,1);
  assert.equal(messages.length,3);
  assert.equal(messages[2].body.token,token);
  assert.notEqual(messages[2].body.event_key,event_key);
  assert.equal(messages[2].body.message,'We use Salesforce.');
  assert.ok(await log.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight<3));
  assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const bounds=await (await frame.frameElement()).boundingBox();
  assert.ok(bounds&&bounds.y>=0&&bounds.y+bounds.height<=480);
  await page.setViewportSize({width:390,height:844});
  console.log(engine+' compact screen and second turn PASS');
  await frame.getByRole('button',{name:'Close'}).click();
  await page.waitForFunction(()=>!document.activeElement||document.activeElement.tagName!=='IFRAME');
  console.log(engine+' authorized handshake PASS');
  await page.goto('https://widget-qa.example.test:8444');
  await page.waitForSelector('#ai-sales-launcher-'+id);
  await page.keyboard.press('Tab');await page.keyboard.press('Tab');await page.keyboard.press('Enter');
  await page.waitForTimeout(6500);
  assert.equal(page.frames().some(f=>f.url()===origin+'/embed/'+id),false,'unauthorized frame must not remain');
  assert.equal(await page.getByText('Hosted fallback',{exact:true}).count(),1);
  console.log(engine+' unauthorized fallback PASS');
  // Both the host page and inline frame must fit a compact mobile viewport.
  await page.setViewportSize({width:320,height:480});
  await page.goto(allowed+'/inline');
  const inline=page.frameLocator('iframe');
  await inline.getByLabel('Contact details').fill('inline@example.test',{timeout:10000});
  assert.equal(await inline.getByRole('button',{name:'Close'}).count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'inline host has no horizontal overflow');
  assert.ok(await inline.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth),'inline consent form fits mobile width');
  const inlineBounds=await page.locator('iframe').boundingBox();
  assert.ok(inlineBounds&&inlineBounds.x>=0&&inlineBounds.x+inlineBounds.width<=320,'inline frame fits mobile host');
  await inline.getByLabel('I agree to share').check();
  await inline.getByLabel('I agree to be contacted').check();
  await inline.getByRole('button',{name:'Start chat'}).click();
  await inline.getByLabel('Your message').fill('Inline test',{timeout:5000});
  await inline.getByRole('button',{name:'Send message'}).click();
  await inline.getByRole('log').getByText('QA reply <b>text</b>').waitFor({timeout:5000});
  assert.equal(await inline.getByRole('log').locator('article.visitor').evaluate(el=>getComputedStyle(el).textAlign),'left');
  assert.equal(await inline.getByRole('log').locator('article.assistant').evaluate(el=>getComputedStyle(el).textAlign),'right');
  assert.equal(sessions.length,2);
  assert.equal(messages.length,4);
  assert.equal(messages[3].body.message,'Inline test');
  assert.ok(await inline.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth),'inline conversation fits compact width');
  assert.ok(await inline.getByRole('log').evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight<3),'inline transcript remains scrolled to latest reply');
  await page.setViewportSize({width:390,height:844});
  assert.ok(await inline.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth),'inline conversation fits standard phone width');
  console.log(engine+' mobile inline consent and transcript PASS');
  await page.goto('https://widget-qa.example.test:8444/inline');
  assert.equal(await inline.locator('#widget-config').count(),0);
  assert.equal(await page.getByRole('link').getAttribute('href'),origin+'/chat/'+id);
  await page.goto(origin+'/embed/'+id+'?layout=inline');
  await page.getByText('Embedding unavailable').waitFor({timeout:5000});
  assert.equal(sessions.length,2);
  console.log(engine+' inline chat, denied origin and standalone rejection PASS');
  await page.setViewportSize({width:320,height:480});
  await page.goto(allowed+'/direct');
  await page.frameLocator('iframe').getByRole('heading',{name:'Website chat'}).waitFor();
  assert.equal(await page.frameLocator('iframe').getByRole('link',{name:'Open chat in a new tab'}).getAttribute('href'),'/chat/'+id);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'direct fallback host fits compact width');
  assert.ok(await page.frameLocator('iframe').locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth),'direct fallback content fits compact width');
  console.log(engine+' mobile direct iframe fallback PASS');
  console.log(engine+' direct iframe without parent script PASS');
  await page.goto('https://widget-qa.example.test:8444/direct');
  await page.waitForLoadState('load');
  assert.equal(await page.frameLocator('iframe').getByRole('heading',{name:'Website chat'}).count(),0);
  console.log(engine+' direct iframe unauthorized origin PASS');
 }finally{await browser.close();if(profile)rmSync(profile,{recursive:true,force:true});}
}finally{for(const s of servers)s.close();}
