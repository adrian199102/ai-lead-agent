const PRICE_ID = /^pri_[a-z0-9]{26}$/
const PRODUCT_ID = /^pro_[a-z0-9]{26}$/
const SANDBOX_BASE = 'https://sandbox-api.paddle.com'

/** Read-only, sandbox-only catalog validation. No transaction or payment API. */
export async function verifySandboxStarterCatalog({ env = process.env, fetchImpl = fetch } = {}) {
  if (env.PADDLE_ENVIRONMENT !== 'sandbox' ||
      (env.VERCEL && env.VERCEL_ENV !== 'preview') ||
      typeof env.PADDLE_API_KEY !== 'string' || !env.PADDLE_API_KEY.startsWith('pdl_sdbx_apikey_') ||
      !PRICE_ID.test(env.PADDLE_STARTER_PRICE_ID ?? '')) {
    throw new Error('Paddle sandbox configuration unavailable')
  }
  const id = env.PADDLE_STARTER_PRICE_ID
  let result
  try {
    const response = await fetchImpl(SANDBOX_BASE + '/prices/' + id + '?include=product', {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + env.PADDLE_API_KEY, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8000)
    })
    if (!response.ok) throw new Error('Paddle request failed')
    result = (await response.json()).data
  } catch {
    // Do not propagate provider bodies, credentials or network error details.
    throw new Error('Paddle sandbox catalog unavailable')
  }
  if (!result || result.id !== id || result.status !== 'active' || result.type !== 'standard' ||
      !PRODUCT_ID.test(result.product_id ?? '') || result.product?.id !== result.product_id ||
      result.product?.status !== 'active' || result.product?.tax_category !== 'saas' ||
      result.unit_price?.currency_code !== 'USD' || result.unit_price?.amount !== '2900' ||
      result.billing_cycle?.interval !== 'month' || result.billing_cycle?.frequency !== 1 ||
      result.trial_period !== null || result.quantity?.minimum !== 1 || result.quantity?.maximum !== 1 ||
      !Array.isArray(result.unit_price_overrides) || result.unit_price_overrides.length !== 0) {
    throw new Error('Paddle sandbox Starter catalog mismatch')
  }
  return { priceId: id, productId: result.product_id, currency: 'USD', amountMinor: 2900, interval: 'month' }
}
