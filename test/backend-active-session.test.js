import test from 'node:test'
import assert from 'node:assert/strict'
import { verifyActiveSession } from '../supabase/drafts/backend-active-session.mjs'
const user = '11111111-1111-4111-8111-111111111111'
const session = '22222222-2222-4222-8222-222222222222'
const token = overrides => 'Bearer e30.' + Buffer.from(JSON.stringify({sub:user,session_id:session,exp:Math.floor(Date.now()/1000)+600,...overrides})).toString('base64url') + '.mock'
test('session guard verifies exact token before database lookup', async () => {
  const bearer = token({})
  const calls = []
  const db = {auth:{getUser:async t=>{assert.equal(t,bearer.slice(7));calls.push('auth');return {data:{user:{id:user}}}}},rpc:async (name,args)=>{calls.push('rpc');assert.equal(name,'check_backend_active_session');assert.deepEqual(args,{p_user_id:user,p_session_id:session});return {data:true}}}
  assert.equal((await verifyActiveSession(db,bearer)).status,200)
  assert.deepEqual(calls,['auth','rpc'])
})
test('invalid identity or claims never reach database', async () => {
  const db = {auth:{getUser:async()=>({data:{user:{id:user}}})},rpc:async()=>assert.fail('unexpected lookup')}
  for(const bearer of [undefined,'Bearer invalid',token({session_id:null}),token({session_id:'bad'}),token({sub:session}),token({exp:0})]) assert.equal((await verifyActiveSession(db,bearer)).status,401)
  db.auth.getUser=async()=>({error:{message:'invalid'}})
  assert.equal((await verifyActiveSession(db,token({}))).status,401)
})
test('revoked session and unavailable database fail closed', async () => {
  const db={auth:{getUser:async()=>({data:{user:{id:user}}})}}
  for(const [result,status] of [[{data:false},401],[{data:null},503],[{data:true,error:{message:'unavailable'}},503]]) {
    db.rpc=async()=>result
    assert.equal((await verifyActiveSession(db,token({}))).status,status)
  }
  db.rpc=async()=>{throw Error('unavailable')}
  assert.equal((await verifyActiveSession(db,token({}))).status,503)
})
