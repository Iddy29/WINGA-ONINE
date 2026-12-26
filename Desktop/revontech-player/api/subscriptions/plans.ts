import { getPlans, effectivePrice } from '../_lib/auth.js'

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method not allowed' })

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
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || 'Could not load plans' })
  }
}
