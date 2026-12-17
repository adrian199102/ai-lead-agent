import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const route=readFileSync(new URL('../web/app/embed/[widgetId]/route.ts',import.meta.url),'utf8');
const policy=readFileSync(new URL('../web/lib/widget-embed-policy.ts',import.meta.url),'utf8');
test('embed route defaults to disabled before privileged lookup',()=>{
 assert.match(route,/WIDGET_EMBED_PREVIEW_ENABLED!=='true'/);
 assert.ok(route.indexOf("WIDGET_EMBED_PREVIEW_ENABLED!=='true'")<route.indexOf("adminClient().rpc"));
 assert.match(route,/!uuid.test\(widgetId\)/);
});
test('embed policy is derived from database not caller origin',()=>{
 assert.match(route,/rpc\('get_widget_embed_policy',\{p_widget_id:widgetId\}\)/);
 assert.match(route,/embedPolicy\(data,widgetId\)/);
 assert.match(route,/if\(!policy.allowed\)return respond/);
 assert.match(policy,/w.id!==requestedId\|\|w.enabled!==true/);
 assert.match(policy,/if\(!origins\?\.length\)return deny/);
});
test('embed shell has no model or session admission and fails closed',()=>{
 assert.match(route,/catch\{return respond\('Embedding unavailable',503,deny.headers/);
 assert.match(policy,/frame-ancestors 'none'/);
 assert.match(policy,/'X-Frame-Options':'DENY'/);
 assert.match(policy,/'Cache-Control':'private, no-store'/);
 assert.doesNotMatch(route,/newToken\(|extract\(|WebsiteChat|<script/);
});
