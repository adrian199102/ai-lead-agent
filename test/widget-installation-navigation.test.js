import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../web/'+p,import.meta.url),'utf8');
test('Website Chat follows ICE in sidebar and dashboard',()=>{
 const nav=read('components/dashboard-nav.tsx');
 assert.match(nav, /id:'ice-monitoring'[^\n]+\n\s*\{id:'website-chat',label:'Website Chat'/);
 assert.ok(nav.includes("href={'#'+id}"));
 assert.ok(nav.includes("aria-current={active===id?'location':undefined}"));
 assert.ok(read('components/website-chat-settings.tsx').includes('id="website-chat"'));
 const page=read('app/dashboard/page.tsx');
 assert.ok(page.indexOf('<IceMonitoring ')<page.indexOf('<WebsiteChatSettings '));
 assert.ok(page.indexOf('<WebsiteChatSettings ')<page.indexOf('<section id="sales-monitoring"'));
});
test('installation labels remain customer-facing and preview warnings remain visible',()=>{
 const ui=read('components/widget-installation.tsx');
 for(const label of ['Connect Your AI Sales Agent','Floating Chat','Embedded Chat','Direct Chat Link','Copy Installation Code','Do not install on customer websites','Live embedded conversations are not available yet.'])assert.ok(ui.includes(label),label);
 assert.ok(read('components/website-chat-settings.tsx').includes('canEdit&&current&&<WidgetInstallation'));
 assert.ok(read('components/widget-origin-settings.tsx').includes('Authorized Websites'));
});
