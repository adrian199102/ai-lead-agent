import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('preview assets match source exactly and are fixed allowlist',()=>{
 const source=read('web/lib/widget-preview-assets.ts');const assets=JSON.parse(source.slice(source.indexOf(' = ')+3));
 assert.deepEqual(Object.keys(assets).sort(),['bootstrap.js','bridge.mjs','embedded-launcher.mjs','frame-controller.mjs','frame-entry.mjs','frame-session.mjs','origins.mjs','parent-controller.mjs','preview-launcher.mjs']);
 for(const [name,body] of Object.entries(assets))assert.equal(body,read('web/widget-drafts/'+name));
 const route=read('web/app/widget-preview/[asset]/route.ts');assert.match(route,/VERCEL_ENV!=='preview'/);assert.match(route,/WIDGET_EMBED_PREVIEW_ENABLED!=='true'/);assert.doesNotMatch(route,/const launcherAssets=.*frame-session/);assert.match(route,/hasOwnProperty.call\(frameAssets,asset\)/);
});
test('iframe route uses preview gate and server-generated nonce',()=>{const route=read('web/app/embed/[widgetId]/route.ts');assert.match(route,/VERCEL_ENV!=='preview'/);assert.match(route,/randomBytes\(16\)/);assert.match(route,/allowedOrigins:policy\.origins/);assert.match(route,/respond\(shell.html,200,shell.headers\)/);});
