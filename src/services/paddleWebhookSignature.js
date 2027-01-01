import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Paddle Billing signature verification. Call on the exact wire bytes before
 * parsing JSON. This is a primitive, not a webhook endpoint or event deduper.
 */
export function verifyPaddleWebhookSignature({ rawBody, signature, secret, nowMs = Date.now() } = {}) {
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0 || rawBody.length > 1024 * 1024 ||
      typeof signature !== 'string' || signature.length > 4096 ||
      typeof secret !== 'string' || !secret.trim() || !Number.isFinite(nowMs)) return false

  let timestamp
  const signatures = []
  for (const part of signature.split(';')) {
    const match = /^([a-zA-Z0-9_]+)=([^=;]+)$/.exec(part.trim())
    if (!match) return false
    const [, key, value] = match
    if (key === 'ts') {
      if (timestamp !== undefined || !/^\d{1,12}$/.test(value)) return false
      timestamp = value
    } else if (key === 'h1') {
      if (!/^[a-fA-F0-9]{64}$/.test(value)) return false
      signatures.push(Buffer.from(value, 'hex'))
    }
  }
  if (timestamp === undefined || !signatures.length) return false
  const timestampMs = Number(timestamp) * 1000
  // Same five-second tolerance as the Paddle SDK; also reject future timestamps.
  if (!Number.isSafeInteger(timestampMs) || Math.abs(nowMs - timestampMs) > 5000) return false

  const expected = createHmac('sha256', secret)
    .update(timestamp + ':', 'utf8').update(rawBody).digest()
  return signatures.some(candidate => timingSafeEqual(candidate, expected))
}
