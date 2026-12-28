import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateBillingEntitlement as evaluate } from '../src/services/billingEntitlement.js'
const now = Date.parse('2026-12-21T00:00:00Z')
const period = { status: 'trialing', periodStartsAt: '2026-12-20T00:00:00Z', periodEndsAt: '2027-01-03T00:00:00Z', usage: 99, limit: 100 }
test('trial: allows eligible trial usage', () => assert.deepEqual(evaluate(period, now), { allowBillableWork: true, reason: 'entitled', remaining: 1 }))
test('trial: enforces exact quota boundary', () => assert.equal(evaluate({ ...period, usage: 100 }, now).reason, 'usage_limit_reached'))
test('trial: exact expiry is denied', () => assert.equal(evaluate(period, Date.parse(period.periodEndsAt)).reason, 'billing_period_inactive'))
test('trial: not-yet-started period denied', () => assert.equal(evaluate(period, Date.parse(period.periodStartsAt) - 1).reason, 'billing_period_inactive'))
test('paid: active and valid period is entitled', () => assert.equal(evaluate({ ...period, status: 'active' }, now).allowBillableWork, true))
test('paid: inactive, unknown or delinquent subscriptions cannot incur model costs', () => {
  for (const status of ['past_due','paused','canceled','expired','pending','unknown']) assert.equal(evaluate({ ...period, status }, now).allowBillableWork, false)
})
test('billing: malformed or missing records fail closed', () => {
  for (const record of [null, { ...period, usage: -1 }, { ...period, limit: 0 }, { ...period, usage: '0' }, { ...period, periodEndsAt: 'invalid' }, { ...period, periodStartsAt: period.periodEndsAt }]) assert.equal(evaluate(record, now).reason, 'billing_unavailable')
})

test('billing diagnostics and payment coverage are not trusted entitlement records', () => {
  for (const record of [
    { sandbox_payment_status: 'payment_covered_candidate', access_granted: false },
    { ...period, status: 'payment_covered_candidate' },
    { ...period, status: 'subscription_unverified' },
    { ...period, status: 'adjustment_hold' }
  ]) assert.equal(evaluate(record, now).allowBillableWork, false)
})
test('malformed numeric and time boundaries fail closed without coercion', () => {
  for (const record of [
    { ...period, usage: Number.MAX_SAFE_INTEGER + 1 },
    { ...period, limit: Number.MAX_SAFE_INTEGER + 1 },
    { ...period, usage: 1.5 },
    { ...period, limit: Infinity },
    { ...period, periodStartsAt: null },
    { ...period, periodEndsAt: 1800000000000 }
  ]) assert.equal(evaluate(record, now).allowBillableWork, false)
  for (const time of [NaN, Infinity, String(now)]) assert.equal(evaluate(period, time).allowBillableWork, false)
})
test('pure paid candidate requires both an active period and remaining budget', () => {
  const paid = { ...period, status: 'active' }
  assert.equal(evaluate(paid, Date.parse(paid.periodStartsAt)).allowBillableWork, true)
  assert.equal(evaluate(paid, Date.parse(paid.periodEndsAt)).allowBillableWork, false)
  assert.equal(evaluate({ ...paid, usage: paid.limit }, now).allowBillableWork, false)
})
