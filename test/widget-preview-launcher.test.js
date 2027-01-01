import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountPreview} from '../web/widget-drafts/preview-launcher.mjs';
const id='93000000-0000-0000-0000-000000000001';
function fixture(){
 const nodes=[];
 const doc={body:{append(n){nodes.push(n)}},getElementById(k){return nodes.find(n=>n.id===k)},createElement(tag){return {tag,children:[],append(n){this.children.push(n)},remove(){const i=nodes.indexOf(this);if(i>=0)nodes.splice(i,1)}}}};
 const hostWindow={location:{origin:'https://shop.example.com'}};
 const script={src:'https://widget.example.com/widget-preview/bootstrap.js',getAttribute:()=>id};
 return {nodes,doc,hostWindow,script};
}
test('WID-U001 fallback without Shadow DOM and duplicate prevention',()=>{
 const f=fixture(),c=mountPreview(f);assert.ok(c);assert.equal(f.nodes.length,1);
 assert.equal(f.nodes[0].children[0].href,'https://widget.example.com/chat/'+id);
 assert.equal(mountPreview(f),null);c.dispose();assert.equal(f.nodes.length,0);
});
test('WID-U002 invalid identifiers and insecure or same-origin scripts rejected',()=>{
 for(const src of ['http://widget.example.com/a','https://shop.example.com/a','invalid']){const f=fixture();f.script.src=src;assert.equal(mountPreview(f),null);assert.equal(f.nodes.length,0);}
 const f=fixture();f.script.getAttribute=()=> 'bad';assert.equal(mountPreview(f),null);
});
