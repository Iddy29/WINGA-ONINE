const PLANS = {
  day: { amount: 1000, days: 1 },
  week: { amount: 3000, days: 7 },
  month: { amount: 5000, days: 30 },
}

const FIMIPAY_BASE = process.env.FIMIPAY_BASE_URL || 'https://fimipay.com/api/v1'

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, paid: false, error: 'Method not allowed' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})
  const plan = PLANS[body.plan]
  const orderId = String(body.orderId || '')
  if (!plan) return res.status(400).json({ ok: false, paid: false, error: 'Invalid plan' })
  if (!orderId) return res.status(400).json({ ok: false, paid: false, error: 'Missing order id' })

  if (orderId.startsWith('demo_')) {
    const createdAt = Number(orderId.split('_')[1]) || Date.now()
    const paid = Date.now() - createdAt > 1500
    return res.json({
      ok: true,
      paid,
      status: paid ? 'SUCCESS' : 'PENDING',
      expiresAt: paid ? Date.now() + plan.days * 86400000 : null,
    })
  }

  const key = process.env.FIMIPAY_SECRET_KEY
  if (!key) return res.status(503).json({ ok: false, paid: false, error: 'Payment gateway not configured' })

  try {
    const response = await fetch(`${FIMIPAY_BASE}/payment/order_status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ order_id: orderId }),
    })
    const data = await response.json().catch(() => null)
    const status = String(data?.data?.payment_status || '').toUpperCase()
    const paid = status === 'SUCCESS'
    return res.json({
      ok: true,
      paid,
      status,
      expiresAt: paid ? Date.now() + plan.days * 86400000 : null,
    })
  } catch (e) {
    return res.status(502).json({ ok: false, paid: false, error: e?.message || 'Payment gateway unavailable' })
  }
}
