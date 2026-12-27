import { getPlans, effectivePrice } from '../_lib/auth.js'
import { applyApiHeaders, setCors, rateLimit, rateLimitResponse } from '../_lib/security.js'

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'GET, OPTIONS', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const limit = rateLimit(req, 'plans', 120, 60 * 1000)
  if (!limit.ok) return rateLimitResponse(res, limit.retryAfter)

  try {
    const plans = await getPlans()
    const list = Object.entries(plans).map(([id, plan]) => ({
      id,
      label: plan.label,
      amount: plan.amount,
      days: plan.days,
      offer: plan.offer,
      price: effectivePrice(plan),
    }))
    return res.json({ ok: true, plans: list })
  } catch {
    return res.status(500).json({ ok: false, error: 'Could not load plans' })
  }
}
