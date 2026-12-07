import process from 'node:process'
import { bearerToken, verifyToken, saveOrder } from '../_lib/auth.js'

const PLANS: Record<string, { amount: number; days: number }> = {
  day: { amount: 1000, days: 1 },
  week: { amount: 3000, days: 7 },
  month: { amount: 5000, days: 30 },
}

const FIMIPAY_BASE = process.env.FIMIPAY_BASE_URL || 'https://fimipay.com/api/v1'

function normalizePhone(input: string): string | null {
  const digits = String(input || '').replace(/\D/g, '')
  let msisdn = digits
  if (msisdn.startsWith('0') && msisdn.length === 10) msisdn = `255${msisdn.slice(1)}`
  else if (msisdn.length === 9) msisdn = `255${msisdn}`
  if (msisdn.startsWith('255') && msisdn.length === 12) return msisdn
  return null
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return res.status(401).json({ ok: false, error: 'Please sign in first' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})
  const planId = String(body.plan || '')
  const plan = PLANS[planId]
  const phone = normalizePhone(body.phone)
  if (!plan) return res.status(400).json({ ok: false, error: 'Invalid plan' })
  if (!phone) return res.status(400).json({ ok: false, error: 'Enter a valid Tanzanian phone number, e.g. 0712 345 678' })

  const orderId = `winga_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  const baseOrder = {
    email: payload.email,
    plan: planId,
    amount: plan.amount,
    days: plan.days,
    phone,
    createdAt: Date.now(),
    status: 'PENDING',
  }

  const key = process.env.FIMIPAY_SECRET_KEY
  if (!key) {
    if (process.env.PAYMENTS_DEMO === '1') {
      const demoId = `demo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
      await saveOrder(demoId, { ...baseOrder, orderId: demoId, demo: true })
      return res.json({
        ok: true,
        demo: true,
        orderId: demoId,
        amount: plan.amount,
        days: plan.days,
        message: 'Demo mode: payment will be simulated.',
      })
    }
    return res.status(503).json({
      ok: false,
      error: 'Mobile money is not configured yet. Set FIMIPAY_SECRET_KEY (and optionally PAYMENTS_DEMO=1 for testing).',
    })
  }

  try {
    const response = await fetch(`${FIMIPAY_BASE}/payment/create_order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        buyer_phone: phone,
        amount: plan.amount,
        currency: 'TZS',
        order_id: orderId,
        payment_method: 'mobile',
      }),
    })
    const data: any = await response.json().catch(() => null)
    if (!response.ok || !data || data.status !== 'success') {
      return res.status(502).json({ ok: false, error: data?.message || data?.error || 'Could not start the mobile money payment' })
    }
    const gatewayOrderId = data.data?.order_id || orderId
    await saveOrder(gatewayOrderId, { ...baseOrder, orderId: gatewayOrderId })
    return res.json({
      ok: true,
      demo: false,
      orderId: gatewayOrderId,
      amount: plan.amount,
      days: plan.days,
      paymentStatus: data.data?.payment_status,
      message: data.message,
    })
  } catch (e: any) {
    return res.status(502).json({ ok: false, error: e?.message || 'Payment gateway unavailable' })
  }
}
