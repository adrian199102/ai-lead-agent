import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,writeFile,mkdtemp,symlink,rm,mkdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
const A='11111111-1111-4111-8111-111111111111', U='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', S='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', L='22222222-2222-4222-8222-222222222222'
test('staged authenticated qualification admits only one concurrent extraction',async t=>{
 const root=await mkdtemp(join(tmpdir(),'api-admission-'))
 t.after(()=>rm(root,{recursive:true,force:true}))
 const draft=JSON.parse(await readFile('supabase/drafts/api-extraction-integration.json','utf8'))
 for(const [path,entry] of [['server.js',draft.server],['src/services/activeSession.js',draft.activeSession]]){
  const bytes=await readFile(path)
  assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),entry.baseBlob)
 }
 // Isolate the staged modules; retain all other source imports through symlinks.
 const {cp}=await import('node:fs/promises')
 await cp('src',join(root,'src'),{recursive:true})
 await symlink(resolve('node_modules'),join(root,'node_modules'),'dir')
 await writeFile(join(root,'package.json'),'{"type":"module"}')
 await writeFile(join(root,'server.js'),draft.server.source)
 await writeFile(join(root,'src/services/activeSession.js'),draft.activeSession.source)
 await writeFile(join(root,'src/services/apiExtractionAdmission.js'),await readFile('supabase/drafts/api-extraction-admission.mjs'))
 const {buildApp}=await import(join(root,'server.js'))
 let reserved=false, extracted=0, persisted=null
 const db={auth:{getUser:async()=>({data:{user:{id:U}},error:null})},from(table){return {select(){return this},eq(){return this},async maybeSingle(){return {data:table==='business_memberships'?{role:'owner'}:table==='inbound_events'?persisted:table==='qualification_assessments'?{policy_version:1,required_fields:['budget','timeline'],missing_fields:[],completeness_score:100,next_action:'review_qualification',qualification_decision:'pending'}:null,error:null}}}},async rpc(name,args){
 if(name==='check_backend_active_session')return {data:true,error:null}
 if(name==='reserve_api_extraction'){assert.equal(args.p_session_id,S);if(reserved)return {data:'busy',error:null};reserved=true;return {data:'reserved',error:null}}
 if(name==='create_qualified_lead_authorized'){assert.equal(args.p_user_id,U);assert.equal(args.p_session_id,S);persisted={lead_id:L,payload_hash:args.p_payload_hash};return {data:[{out_lead_id:L,out_duplicate:false}],error:null}}
 throw Error('unexpected RPC '+name)
 }}
 let release,entered
 const gate=new Promise(r=>release=r), started=new Promise(r=>entered=r)
 const app=buildApp({db,env:{NODE_ENV:'test'},extract:async()=>{extracted++;entered();await gate;return {budget:'100k',timeline:'next month'}}})
 t.after(()=>app.close())
 const token='e30.'+Buffer.from(JSON.stringify({sub:U,session_id:S,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.mock'
 const request={method:'POST',url:'/v1/leads/qualify',headers:{authorization:'Bearer '+token,'idempotency-key':'race'},payload:{business_id:A,message:'Budget 100k next month'}}
 const first=app.inject(request)
 try {
 await started
 const others=await Promise.all(Array.from({length:9},()=>app.inject(request)))
 assert.ok(others.every(r=>r.statusCode===409 && r.json().error==='Request in progress' && r.headers['retry-after']==='2'))
 assert.equal(extracted,1)
 } finally {release()}
 assert.equal((await first).statusCode,201)
 assert.equal(extracted,1)
})

test('staged inbound admission rejects foreign leads and admits only one extraction',async t=>{
 const root=await mkdtemp(join(tmpdir(),'api-admission-'))
 t.after(()=>rm(root,{recursive:true,force:true}))
 const draft=JSON.parse(await readFile('supabase/drafts/api-extraction-integration.json','utf8'))
 for(const [path,entry] of [['server.js',draft.server],['src/services/activeSession.js',draft.activeSession]]){
  const bytes=await readFile(path)
  assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),entry.baseBlob)
 }
 // Isolate the staged modules; retain all other source imports through symlinks.
 const {cp}=await import('node:fs/promises')
 await cp('src',join(root,'src'),{recursive:true})
 await symlink(resolve('node_modules'),join(root,'node_modules'),'dir')
 await writeFile(join(root,'package.json'),'{"type":"module"}')
 await writeFile(join(root,'server.js'),draft.server.source)
 await writeFile(join(root,'src/services/activeSession.js'),draft.activeSession.source)
 await writeFile(join(root,'src/services/apiExtractionAdmission.js'),await readFile('supabase/drafts/api-extraction-admission.mjs'))
 const {buildApp}=await import(join(root,'server.js'))
 let reserved=false, extracted=0, persisted=null, foreign=true
 const db={auth:{getUser:async()=>({data:{user:{id:U}},error:null})},from(table){return {select(){return this},eq(){return this},async maybeSingle(){return {data:table==='business_memberships'?{role:'owner'}:table==='inbound_events'?persisted:table==='qualification_assessments'?{policy_version:1,required_fields:['budget','timeline'],missing_fields:[],completeness_score:100,next_action:'review_qualification',qualification_decision:'pending'}:null,error:null}}}},async rpc(name,args){
 if(name==='check_backend_active_session')return {data:true,error:null}
 if(name==='reserve_api_extraction'){assert.equal(args.p_session_id,S);assert.equal(args.p_operation,'inbound');assert.equal(args.p_lead_id,L);if(foreign)return {data:'not_found',error:null};if(reserved)return {data:'busy',error:null};reserved=true;return {data:'reserved',error:null}}
 if(name==='append_assess_and_reply_inbound_message_authorized'){assert.equal(args.p_user_id,U);assert.equal(args.p_session_id,S);return {data:[{out_message_id:L,out_duplicate:false,out_outbound_message_id:L,out_outbound_reply:'QA reply'}],error:null}}
 throw Error('unexpected RPC '+name)
 }}
 let release,entered
 const gate=new Promise(r=>release=r), started=new Promise(r=>entered=r)
 const app=buildApp({db,env:{NODE_ENV:'test'},extract:async()=>{extracted++;entered();await gate;return {budget:'100k',timeline:'next month'}}})
 t.after(()=>app.close())
 const token='e30.'+Buffer.from(JSON.stringify({sub:U,session_id:S,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.mock'
 const request={method:'POST',url:'/v1/leads/'+L+'/messages/inbound',headers:{authorization:'Bearer '+token,'idempotency-key':'race'},payload:{business_id:A,message:'Budget 100k next month'}}
 assert.equal((await app.inject(request)).statusCode,404)
 assert.equal(extracted,0)
 foreign=false
 const first=app.inject(request)
 try {
 await started
 const others=await Promise.all(Array.from({length:9},()=>app.inject(request)))
 assert.ok(others.every(r=>r.statusCode===409 && r.json().error==='Request in progress' && r.headers['retry-after']==='2'))
 assert.equal(extracted,1)
 } finally {release()}
 assert.equal((await first).statusCode,201)
 assert.equal(extracted,1)
})

for (const operation of ['qualify','inbound']) {
 for (const [code,status,message] of [['28000',401,'Unauthorized'],['42501',403,'Forbidden']]) {
  test('in-flight '+operation+' persistence rejects '+code,{timeout:10000},async t=>{
 const root=await mkdtemp(join(tmpdir(),'api-admission-'))
 t.after(()=>rm(root,{recursive:true,force:true}))
 const draft=JSON.parse(await readFile('supabase/drafts/api-extraction-integration.json','utf8'))
 for(const [path,entry] of [['server.js',draft.server],['src/services/activeSession.js',draft.activeSession]]){
  const bytes=await readFile(path)
  assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),entry.baseBlob)
 }
 // Isolate the staged modules; retain all other source imports through symlinks.
 const {cp}=await import('node:fs/promises')
 await cp('src',join(root,'src'),{recursive:true})
 await symlink(resolve('node_modules'),join(root,'node_modules'),'dir')
 await writeFile(join(root,'package.json'),'{"type":"module"}')
 await writeFile(join(root,'server.js'),draft.server.source)
 await writeFile(join(root,'src/services/activeSession.js'),draft.activeSession.source)
 await writeFile(join(root,'src/services/apiExtractionAdmission.js'),await readFile('supabase/drafts/api-extraction-admission.mjs'))
 const {buildApp}=await import(join(root,'server.js'))

   let revoked=false, extracted=0, writes=0, checks=0
   const db={auth:{getUser:async()=>({data:{user:{id:U}},error:null})},from(table){return {select(){return this},eq(){return this},async maybeSingle(){return {data:table==='business_memberships'?{role:'owner'}:null,error:null}}}},async rpc(name,args){
    if(name==='check_backend_active_session')return {data:true,error:null}
    if(name==='reserve_api_extraction')return {data:'reserved',error:null}
    if(name===(operation==='qualify'?'create_qualified_lead_authorized':'append_assess_and_reply_inbound_message_authorized')){
     checks++;assert.equal(args.p_user_id,U);assert.equal(args.p_session_id,S)
     if(revoked)return {data:null,error:{code,message:'private database detail'}}
     writes++;throw Error('unexpected write')
    }
    throw Error('unexpected RPC '+name)
   }}
   const app=buildApp({db,env:{NODE_ENV:'test'},extract:async()=>{extracted++;revoked=true;return {budget:'100k',timeline:'next month'}}})
   t.after(()=>app.close())
   const token='e30.'+Buffer.from(JSON.stringify({sub:U,session_id:S,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.mock'
   const response=await app.inject({method:'POST',url:operation==='qualify'?'/v1/leads/qualify':'/v1/leads/'+L+'/messages/inbound',headers:{authorization:'Bearer '+token,'idempotency-key':'revoked'},payload:{business_id:A,message:'Budget 100k next month'}})
   assert.equal(response.statusCode,status)
   assert.equal(response.json().error,message)
   assert.equal(extracted,1)
   assert.equal(checks,1)
   assert.equal(writes,0)
  })
 }
}
