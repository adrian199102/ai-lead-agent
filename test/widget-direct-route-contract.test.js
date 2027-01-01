import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderDirectFrameShell} from '../web/widget-drafts/direct-frame-shell.mjs';
const route=readFileSync(new URL('../web/app/embed-direct/[widgetId]/route.ts',import.meta.url),'utf8');
const id='93000000-0000-4000-8000-000000000001';
test('direct endpoint retains preview, widget and policy gates',()=>{
 for(const token of ["process.env.VERCEL_ENV!=='preview'","process.env.WIDGET_EMBED_PREVIEW_ENABLED!=='true'","widgetId!==process.env.WIDGET_EMBED_QA_WIDGET_ID","!uuid.test(widgetId)","get_widget_embed_policy","if(!policy.allowed)","allowedOrigins:policy.origins"])assert.ok(route.includes(token),token);
 assert.ok(route.indexOf('WIDGET_EMBED_QA_WIDGET_ID')<route.indexOf("rpc('get_widget_embed_policy'"));
});
test('direct shell requires canonical authorized origins and has no executable script',()=>{
 const shell=renderDirectFrameShell({widgetId:id,allowedOrigins:['https://shop.example.com']});
 assert.match(shell.headers['Content-Security-Policy'],/^frame-ancestors https:\/\/shop\.example\.com;/);
 assert.match(shell.headers['Content-Security-Policy'],/default-src 'none'/);
 assert.ok(!shell.html.includes('<script'));
 assert.throws(()=>renderDirectFrameShell({widgetId:id,allowedOrigins:[]}));
 assert.throws(()=>renderDirectFrameShell({widgetId:id,allowedOrigins:['https://*.example.com']}));
 assert.throws(()=>renderDirectFrameShell({widgetId:'invalid',allowedOrigins:['https://shop.example.com']}));
});
