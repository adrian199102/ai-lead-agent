import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const route=read('web/app/api/website-chat-origins/route.ts');
const settings=read('web/components/website-chat-settings.tsx');
const editor=read('web/components/widget-origin-settings.tsx');
test('widget settings route checks active session and scoped membership',()=>{
 assert.match(route,/await verifyCurrentActiveSession\(db\)/);
 assert.match(route,/\.eq\('business_id',businessId\)\.eq\('user_id',active\.user\.id\)/);
 assert.match(route,/\['owner','admin'\]\.includes\(data\.role\)/);
});
test('widget write rejects cross-origin and uses authenticated setter',()=>{
 const post=route.slice(route.indexOf('export async function POST'));
 assert.ok(post.indexOf("request.headers.get('origin')!==request.nextUrl.origin")>=0);
 assert.ok(post.indexOf('await authorize(business_id)')<post.indexOf("auth.db.rpc('set_widget_allowed_origins'"));
 assert.match(post,/normalizeWidgetOrigins\(origins\)/);
 assert.doesNotMatch(post,/adminClient\(/);
});
test('widget policy lookup uses tenant-scoped widget ID',()=>{
 const get=route.slice(route.indexOf('export async function GET'),route.indexOf('export async function POST'));
 assert.ok(get.indexOf('await authorize(businessId)')<get.indexOf("adminClient().rpc('get_widget_embed_policy'"));
 assert.match(get,/\.eq\('business_id',businessId\)/);
 assert.match(get,/p_widget_id:data\.id/);
 assert.match(route,/'Cache-Control':'private, no-store'/);
});
test('editor is role gated and requires explicit save',()=>{
 assert.match(settings,/canEdit&&current&&<WidgetOriginSettings/);
 assert.match(editor,/disabled=\{!loaded\|\|busy\}/);
 assert.match(editor,/onClick=\{\(\)=>void save\(\)\}/);
 assert.match(editor,/Embedded chat is not yet available/);
});
