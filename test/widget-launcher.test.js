import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('../web/widget-drafts/launcher.js',import.meta.url),'utf8');
const id='12345678-1234-1234-1234-123456789abc';
function fixture({widget=id,src='https://example.com/widget.js',loading=false}={}){
 const children=[];let ready;
 function element(){return {children:[],appendChild(x){this.children.push(x)},setAttribute(k,v){this[k]=v},attachShadow(){return this.shadow=element()}}}
 const document={currentScript:{src,getAttribute:()=>widget},readyState:loading?'loading':'complete',body:{appendChild:x=>children.push(x)},getElementById:k=>children.find(x=>x.id===k),createElement:element,addEventListener:(event,fn)=>{assert.equal(event,'DOMContentLoaded');ready=fn}};
 return {children,run:()=>runInNewContext(code,{document,URL}),ready:()=>ready()};
}
test('launcher opens isolated hosted chat and prevents duplicates',()=>{const f=fixture();f.run();f.run();assert.equal(f.children.length,1);const a=f.children[0].shadow.children[1];assert.equal(a.href,'https://example.com/chat/'+id);assert.equal(a.rel,'noopener noreferrer');assert.equal(a.target,'_blank')});
test('invalid widget and insecure script do not mount',()=>{for(const options of [{widget:'bad'},{src:'http://example.com/widget.js'}]){const f=fixture(options);f.run();assert.equal(f.children.length,0)}});
test('launcher waits for document readiness',()=>{const f=fixture({loading:true});f.run();assert.equal(f.children.length,0);f.ready();assert.equal(f.children.length,1)});
