import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { verifyPaddleWebhookSignature as verify } from '../src/services/paddleWebhookSignature.js'
const secret = 'test_destination_secret'
const ts = 1797850000
const nowMs = ts * 1000
const body = Buffer.from('{"event_id":"evt_test","data":{"message":"日本語"}}\n')
const sign = (raw = body, time = ts, key = secret) =>
  createHmac('sha256', key).update(String(time) + ':').update(raw).digest('hex')
const signature = 'ts=' + ts + ';h1=' + sign()
const input = { rawBody: body, signature, secret, nowMs }

test('Paddle: valid byte-for-byte signature', () => assert.equal(verify(input), true))
test('Paddle: tampered or reformatted JSON is rejected', () => {
  assert.equal(verify({ ...input, rawBody: Buffer.from(JSON.stringify(JSON.parse(body))) }), false)
  assert.equal(verify({ ...input, rawBody: Buffer.from('{"other":true}') }), false)
})
test('Paddle: wrong webhook destination secret is rejected', () => assert.equal(verify({ ...input, secret: 'wrong' }), false))
test('Paddle: absent secret or signature fails closed', () => {
  assert.equal(verify({ ...input, secret: '' }), false)
  assert.equal(verify({ ...input, signature: '' }), false)
})
test('Paddle: stale and future timestamp rejected, boundary accepted', () => {
  assert.equal(verify({ ...input, nowMs: nowMs + 5001 }), false)
  assert.equal(verify({ ...input, nowMs: nowMs - 5001 }), false)
  assert.equal(verify({ ...input, nowMs: nowMs + 5000 }), true)
})
test('Paddle: multiple signatures accepted only when one is valid', () => {
  const bad = '0'.repeat(64)
  assert.equal(verify({ ...input, signature: 'ts=' + ts + ';h1=' + bad + ';h1=' + sign() }), true)
  assert.equal(verify({ ...input, signature: 'ts=' + ts + ';h1=' + bad }), false)
})
test('Paddle: malformed duplicate timestamp and non-hex signatures denied', () => {
  for (const s of ['ts=' + ts + ';ts=' + ts + ';h1=' + sign(), 'ts=NaN;h1=' + sign(), 'ts=' + ts + ';h1=bad', 'h1=' + sign(), 'ts=' + ts]) {
    assert.equal(verify({ ...input, signature: s }), false)
  }
})
test('Paddle: raw bytes and bounded body required', () => {
  assert.equal(verify({ ...input, rawBody: body.toString() }), false)
  assert.equal(verify({ ...input, rawBody: Buffer.alloc(1024 * 1024 + 1) }), false)
})
