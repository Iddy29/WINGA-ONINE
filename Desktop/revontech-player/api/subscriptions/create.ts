import process from 'node:process'
import { bearerToken, verifyToken, saveOrder, getUser } from '../_lib/auth.js'

const PLANS: Record<string, { amount: number; days: number; label: string }> = {
  day: { amount: 1000, days: 1, label: '1 Day' },
  week: { amount: 3000, days: 7, label: '1 Week' },
  month: { amount: 5000, days: 30, label: '1 Month' },
}

const NETWORK_LABELS: Record<string, string> = {
  mpesa: 'M-Pesa',
  airtel: 'Airtel Money',
  tigo: 'Tigo Pesa',
  halotel: 'Halotel',
}

const DSN_BASE = process.env.DSN_BASE_URL || 'https://www.dsntechnology.co.tz/api/v1'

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

  const network = String(body.network || '')
  const networkLabel = NETWORK_LABELS[network] || ''
  const orderId = `winga_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  const baseOrder = {
    email: payload.email,
    plan: planId,
    amount: plan.amount,
    days: plan.days,
    phone,
    network,
    createdAt: Date.now(),
    status: 'PENDING',
  }

  const apiKey = process.env.DSN_API_KEY
  const userId = process.env.DSN_USER_ID
  if (!apiKey || !userId) {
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
      error: 'Mobile money is not configured yet. Set DSN_API_KEY and DSN_USER_ID.',
    })
  }

  try {
    const user = await getUser(payload.email).catch(() => null)
    const customerName = user?.name || payload.email.split('@')[0] || 'Kitonga TV Customer'
    const description = `Kitonga TV - ${plan.label} subscription${networkLabel ? ` (${networkLabel})` : ''}`

    const response = await fetch(`${DSN_BASE}/collect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
        'X-User-Id': userId,
      },
      body: JSON.stringify({
        amount: plan.amount,
        customer_phone: phone,
        customer_name: customerName,
        description,
      }),
    })
    const data: any = await response.json().catch(() => null)
    if (!response.ok || !data || data.status !== 'success' || !data.order_id) {
      return res.status(502).json({
        ok: false,
        error: data?.message || data?.error || data?.description || 'Could not start the mobile money payment',
      })
    }

    const dsnOrderId = String(data.order_id)
    await saveOrder(dsnOrderId, {
      ...baseOrder,
      orderId: dsnOrderId,
      reference: data.reference || dsnOrderId,
      gatewayReference: data.gateway_reference || '',
      dsnStatus: data.payment_status || 'processing',
      status: 'PROCESSING',
    })

    return res.json({
      ok: true,
      demo: false,
      orderId: dsnOrderId,
      amount: plan.amount,
      days: plan.days,
      paymentStatus: data.payment_status || 'processing',
      message: data.message || 'Check your phone to approve the payment.',
    })
  } catch (e: any) {
    return res.status(502).json({ ok: false, error: e?.message || 'Payment gateway unavailable' })
  }
}
