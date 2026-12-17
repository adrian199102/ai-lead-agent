const {test}=require('node:test');
const assert=require('node:assert/strict');
const id='93000000-0000-0000-0000-000000000001',nonce='a'.repeat(32),origin='https://shop.example.com';
async function setup(side='parent'){
 const {createBridge}=await import('../web/widget-drafts/bridge.mjs');
 const peer={};const bridge=createBridge({widgetId:id,nonce,peerOrigin:origin,peerWindow:peer,side});
 const event=(type,extra={},overrides={})=>({source:peer,origin,data:{protocol:'ai-sales-widget',version:1,widgetId:id,nonce,type,...extra},...overrides});
 return {bridge,event,createBridge,peer};
}
test('WID-B001 strict source, origin, identity and nonce',async()=>{
 const {bridge,event}=await setup();
 for(const e of [event('ready',{}, {source:{}}),event('ready',{}, {origin:'https://shop.example.com.evil.test'}),event('ready',{}, {origin:'null'}),event('ready',{nonce:'b'.repeat(32)}),event('ready',{widgetId:'other'}),event('ready',{version:2}),event('ready',{token:'secret'})])assert.equal(bridge.receive(e),null);
 assert.equal(bridge.state,'waiting');assert.deepEqual(bridge.receive(event('ready')),{type:'ready'});
});
test('WID-B002 handshake and bounded resize',async()=>{
 const {bridge,event}=await setup();
 assert.equal(bridge.receive(event('resize',{height:400})),null);
 assert.equal(bridge.initial().type,'init');bridge.receive(event('ready'));
 for(const height of [0,239,721,400.5,'400',Infinity,NaN])assert.equal(bridge.receive(event('resize',{height})),null);
 assert.deepEqual(bridge.receive(event('resize',{height:400})),{type:'resize',height:400});
 assert.equal(bridge.receive(event('navigate',{url:'https://evil.test'})),null);
 assert.equal(bridge.receive(event('ready')),null);
 assert.deepEqual(bridge.receive(event('close')),{type:'close'});
 assert.equal(bridge.receive(event('resize',{height:400})),null);
});
test('WID-B003 frame accepts init only and rejects wildcard configuration',async()=>{
 const {bridge,event,createBridge,peer}=await setup('frame');
 assert.equal(bridge.receive(event('ready')),null);
 assert.deepEqual(bridge.receive(event('init')),{type:'init'});
 assert.equal(bridge.receive(event('resize',{height:400})),null);
 assert.equal(bridge.initial().type,'ready');
 assert.throws(()=>createBridge({widgetId:id,nonce,peerOrigin:'*',peerWindow:peer,side:'frame'}));
 bridge.close();assert.equal(bridge.receive(event('init')),null);
});
