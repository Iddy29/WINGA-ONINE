import { getPlans, effectivePrice, activateSubscriptionForEmail, deactivateSubscription, clearPendingOrder, isValidEmail, normalizeEmail } from '../_lib/auth.js'
import { applyApiHeaders, setCors, parseBody, rateLimit, rateLimitResponse, isAdmin, cleanText } from '../_lib/security.js'

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const authLimit = rateLimit(req, 'admin-auth', 20, 5 * 60 * 1000)
  if (!authLimit.ok) return rateLimitResponse(res, authLimit.retryAfter)
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  const body = parseBody(req)
  if (!body) return res.status(400).json({ ok: false, error: 'Invalid request' })
  const email = normalizeEmail(body.email)
  if (!isValidEmail(email) || email.length > 160) return res.status(400).json({ ok: false, error: 'Missing account email' })

  try {
    if (String(body.action || 'activate') === 'deactivate') {
      await deactivateSubscription(email)
      return res.json({ ok: true, deactivated: true })
    }

    const planId = cleanText(body.plan || 'week', 20)
    const plan = (await getPlans())[planId]
    if (!plan) return res.status(400).json({ ok: false, error: 'Invalid plan' })

    const subscription = await activateSubscriptionForEmail(email, {
      plan: planId,
      amount: effectivePrice(plan),
      days: plan.days,
      phone: cleanText(body.phone || '', 20),
      manual: true,
      note: cleanText(body.note || '', 200),
    })
    try { await clearPendingOrder(email) } catch { /* ignore */ }
    return res.json({ ok: true, subscription })
  } catch {
    return res.status(400).json({ ok: false, error: 'Could not update subscription' })
  }
}
