import crypto from 'node:crypto'
import process from 'node:process'
import { bearerToken, verifyToken, saveOrder, savePendingOrder, getUser, getPlans, effectivePrice } from '../_lib/auth.js'
import { applyApiHeaders, setCors, parseBody, rateLimit, rateLimitResponse, cleanText } from '../_lib/security.js'

const NETWORK_LABELS: Record<string, string> = {
  mpesa: 'M-Pesa',
  airtel: 'Airtel Money',
  tigo: 'Tigo Pesa',
  halotel: 'Halotel',
}

const DSN_BASE = process.env.DSN_BASE_URL || 'https://www.dsntechnology.co.tz/api/v1'

function normalizePhone(input: unknown): string | null {
  const digits = String(input || '').replace(/\D/g, '')
  let msisdn = digits
  if (msisdn.startsWith('0') && msisdn.length === 10) msisdn = `255${msisdn.slice(1)}`
  else if (msisdn.length === 9) msisdn = `255${msisdn}`
  if (msisdn.startsWith('255') && msisdn.length === 12) return msisdn
  return null
}

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'POST, OPTIONS', 'Content-Type, Authorization')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return res.status(401).json({ ok: false, error: 'Please sign in first' })

  const limit = rateLimit(req, 'order-create', 10, 10 * 60 * 1000, payload.email)
  if (!limit.ok) return rateLimitResponse(res, limit.retryAfter)

  const body = parseBody(req)
  if (!body) return res.status(400).json({ ok: false, error: 'Invalid request' })

  const planId = cleanText(body.plan, 20)
  const phone = normalizePhone(body.phone)
  const plans = await getPlans()
  const plan = plans[planId]
  if (!plan) return res.status(400).json({ ok: false, error: 'Invalid plan' })
  if (!phone) return res.status(400).json({ ok: false, error: 'Enter a valid Tanzanian phone number, e.g. 0712 345 678' })

  const amount = effectivePrice(plan)
  const network = cleanText(body.network, 20).toLowerCase()
  if (network && !NETWORK_LABELS[network]) return res.status(400).json({ ok: false, error: 'Invalid payment network' })
  const networkLabel = NETWORK_LABELS[network] || ''
  const orderId = `winga_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
  const baseOrder = {
    email: payload.email,
    plan: planId,
    amount,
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
      const demoId = `demo_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
      await saveOrder(demoId, { ...baseOrder, orderId: demoId, demo: true })
      try {
        await savePendingOrder(payload.email, {
          orderId: demoId,
          plan: planId,
          phone,
          amount,
          network,
          demo: true,
          createdAt: baseOrder.createdAt,
        })
      } catch { /* keep order as-is */ }
      return res.json({
        ok: true,
        demo: true,
        orderId: demoId,
        amount,
        days: plan.days,
        message: 'Demo mode: payment will be simulated.',
      })
    }
    return res.status(503).json({ ok: false, error: 'Mobile money is not configured yet. Please try again later.' })
  }

  try {
    const user = await getUser(payload.email).catch(() => null)
    const customerName = cleanText(user?.name || payload.email.split('@')[0] || 'Kitonga TV Customer', 80)
    const description = `Kitonga TV - ${plan.label} subscription${networkLabel ? ` (${networkLabel})` : ''}`

    const response = await fetch(`${DSN_BASE}/collect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
        'X-User-Id': userId,
      },
      body: JSON.stringify({
        amount,
        customer_phone: phone,
        customer_name: customerName,
        description,
        order_reference: orderId,
      }),
    })
    const data: any = await response.json().catch(() => null)
    if (!response.ok || !data || data.status !== 'success' || !data.order_id) {
      return res.status(502).json({
        ok: false,
        error: 'Could not start the mobile money payment. Please try again.',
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
    try {
      await savePendingOrder(payload.email, {
        orderId: dsnOrderId,
        plan: planId,
        phone,
        amount,
        network,
        demo: false,
        createdAt: baseOrder.createdAt,
      })
    } catch { /* keep order as-is */ }

    return res.json({
      ok: true,
      demo: false,
      orderId: dsnOrderId,
      amount,
      days: plan.days,
      paymentStatus: data.payment_status || 'processing',
      message: 'Check your phone to approve the payment.',
    })
  } catch {
    return res.status(502).json({ ok: false, error: 'Payment gateway unavailable. Please try again.' })
  }
}
