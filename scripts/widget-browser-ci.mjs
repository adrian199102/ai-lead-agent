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
  if(req.url==='/embed/'+id){const shell=renderFrameShell({widgetId:id,allowedOrigins:[allowed],nonce:'1234567890abcdef1234567890abcdef'});res.writeHead(200,{'Content-Type':'text/html',...shell.headers});res.end(shell.html);return;}
  const name=req.url?.split('/').pop();
  if(req.url==='/widget-preview/'+name&&assets.has(name)){res.writeHead(200,{'Content-Type':'text/javascript',...(name==='frame-session.mjs'?{}:{'Access-Control-Allow-Origin':'*'})});res.end(readFileSync(new URL('../web/widget-drafts/'+name,import.meta.url)));return;}
  res.writeHead(404);res.end();
 });
 for(const port of [8443,8444])await serve(port,(req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});if(req.url==='/direct'){res.end('<!doctype html><iframe title="Direct chat" src="'+origin+'/direct/'+id+'" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>');return;}res.end('<!doctype html><meta name="viewport" content="width=device-width"><a href="'+origin+'/chat/'+id+'">Hosted fallback</a><script async src="'+origin+'/widget-preview/bootstrap.js" data-widget-id="'+id+'"></script>');});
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
  await page.goto(allowed+'/direct');
  await page.frameLocator('iframe').getByRole('heading',{name:'Website chat'}).waitFor();
  assert.equal(await page.frameLocator('iframe').getByRole('link',{name:'Open chat in a new tab'}).getAttribute('href'),'/chat/'+id);
  console.log(engine+' direct iframe without parent script PASS');
  await page.goto('https://widget-qa.example.test:8444/direct');
  await page.waitForLoadState('load');
  assert.equal(await page.frameLocator('iframe').getByRole('heading',{name:'Website chat'}).count(),0);
  console.log(engine+' direct iframe unauthorized origin PASS');
 }finally{await browser.close();if(profile)rmSync(profile,{recursive:true,force:true});}
}finally{for(const s of servers)s.close();}
