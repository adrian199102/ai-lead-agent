import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../web/components/widget-installation.tsx',import.meta.url),'utf8');
test('all eight platform options and customer-facing methods remain available',()=>{
 for(const id of ['custom','wordpress','shopify','wix','squarespace','webflow','social','messaging'])assert.ok(source.includes("id:'"+id+"'"),id);
 for(const label of ['Floating Chat','Embedded Chat','Direct Chat Link','Choose your platform'])assert.ok(source.includes(label),label);
});
test('platform guidance preserves safe fallback and external link isolation',()=>{
 assert.ok(source.includes('not a native messaging integration'));
 assert.ok(source.includes('not verified platform compatibility'));
 assert.ok(source.includes('Do not install preview code on customer websites'));
 assert.ok(source.includes('If embedding is unavailable, use the Direct Chat Link'));
 assert.ok(source.includes('href={help[guide.id]} target="_blank" rel="noopener noreferrer"'));
});

test('platform selection precedes installation instructions and copy actions',()=>{
 const selector=source.indexOf('<select id="chat-platform"');
 const connect=source.indexOf('>Connect Your AI Sales Agent</h3>');
 assert.ok(selector>source.indexOf('>Choose your platform</h3>') && source.includes('>Choose your platform</h3>'));
 assert.ok(selector<connect && connect<source.indexOf('>Copy Direct Chat Link</button>'));
});
