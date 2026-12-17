import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderFrameShell} from '../web/widget-drafts/frame-shell.mjs';
const widgetId='93000000-0000-0000-0000-000000000001',nonce='a'.repeat(32),allowedOrigins=['https://shop.example.com'];
test('WID-S001 exact frame ancestors and nonce-protected module',()=>{
 const {html,headers}=renderFrameShell({widgetId,nonce,allowedOrigins});
 assert.match(headers['Content-Security-Policy'],/frame-ancestors https:\/\/shop\.example\.com;/);
 assert.ok(headers['Content-Security-Policy'].includes("script-src 'nonce-"+nonce+"' 'strict-dynamic'"));
 assert.equal(headers['Cache-Control'],'private, no-store');
 assert.ok(html.includes('nonce="'+nonce+'"'));
 assert.deepEqual(JSON.parse(html.split('id="widget-config">')[1].split('</script>')[0]),{widgetId,allowedOrigins});
});
test('WID-S002 invalid policy, widget and nonce fail closed',()=>{
 for(const patch of [{allowedOrigins:[]},{allowedOrigins:['*']},{allowedOrigins:['https://shop.example.com;']},{widgetId:'<script>'},{nonce:'bad'},{nonce:undefined}])assert.throws(()=>renderFrameShell({widgetId,nonce,allowedOrigins,...patch}));
});
