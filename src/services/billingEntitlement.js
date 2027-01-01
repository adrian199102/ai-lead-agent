/**
 * Pure entitlement decision based on trusted server/database state.
 * Does not authorize callers or reserve usage atomically; a database admission
 * transaction must perform this check and reserve before any model call.
 */
export function evaluateBillingEntitlement(entitlement, nowMs = Date.now()) {
  const denied = reason => ({ allowBillableWork: false, reason })
  if (!entitlement || !Number.isFinite(nowMs)) return denied('billing_unavailable')
  if (!['trialing', 'active'].includes(entitlement.status)) return denied('subscription_inactive')

  const { periodStartsAt, periodEndsAt, usage, limit } = entitlement
  const start = typeof periodStartsAt === 'string' ? Date.parse(periodStartsAt) : NaN
  const end = typeof periodEndsAt === 'string' ? Date.parse(periodEndsAt) : NaN
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start ||
      !Number.isSafeInteger(usage) || usage < 0 ||
      !Number.isSafeInteger(limit) || limit < 1) return denied('billing_unavailable')
  if (nowMs < start || nowMs >= end) return denied('billing_period_inactive')
  if (usage >= limit) return denied('usage_limit_reached')
  return { allowBillableWork: true, reason: 'entitled', remaining: limit - usage }
}
