import process from 'node:process'
import { bearerToken, verifyToken, getOrder, getSubscription, saveSubscription } from '../_lib/auth.js'

const PLANS: Record<string, { amount: number; days: number }> = {
  day: { amount: 1000, days: 1 },
  week: { amount: 3000, days: 7 },
  month: { amount: 5000, days: 30 },
}

const DSN_BASE = process.env.DSN_BASE_URL || 'https://www.dsntechnology.co.tz/api/v1'
const DSN_FAILED = ['failed', 'cancelled', 'expired']

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, paid: false, error: 'Method not allowed' })

  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return res.status(401).json({ ok: false, paid: false, error: 'Please sign in first' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})
  const orderId = String(body.orderId || '')
  if (!orderId) return res.status(400).json({ ok: false, paid: false, error: 'Missing order id' })

  let order: any = null
  try { order = await getOrder(orderId) } catch { order = null }
  if (order?.email && order.email !== payload.email) {
    return res.status(403).json({ ok: false, paid: false, error: 'This order belongs to another account' })
  }

  const planId = String(order?.plan || body.plan || '')
  const plan = PLANS[planId]
  if (!plan) return res.status(400).json({ ok: false, paid: false, error: 'Invalid plan' })

  const finish = async (paid: boolean, status: string, failed = false) => {
    if (!paid) {
      return res.json({
        ok: true,
        paid: false,
        pendingApproval: false,
        failed,
        status,
        expiresAt: null,
        subscription: null,
        ...(failed ? { error: 'Payment failed or was cancelled. Please try again.' } : {}),
      })
    }

    const existing = await getSubscription(payload.email).catch(() => null)
    if (existing && existing.orderId === orderId && existing.status === 'SUCCESS' && existing.expiresAt > Date.now()) {
      return res.json({ ok: true, paid: true, pendingApproval: false, status: 'SUCCESS', expiresAt: existing.expiresAt, subscription: existing })
    }

    const now = Date.now()
    const pending = {
      email: payload.email,
      plan: planId,
      phone: String(order?.phone || ''),
      orderId,
      amount: Number(order?.amount || plan.amount),
      startedAt: now,
      expiresAt: 0,
      status: 'PENDING_APPROVAL',
      updatedAt: now,
    }
    await saveSubscription(payload.email, pending)
    return res.json({
      ok: true,
      paid: false,
      pendingApproval: true,
      status: 'PENDING_APPROVAL',
      expiresAt: null,
      subscription: pending,
      message: 'Payment received. Waiting for admin approval.',
    })
  }

  if (orderId.startsWith('demo_')) {
    const createdAt = Number(orderId.split('_')[1]) || Date.now()
    const paid = Date.now() - createdAt > 1500
    return finish(paid, paid ? 'SUCCESS' : 'PENDING')
  }

  const apiKey = process.env.DSN_API_KEY
  const userId = process.env.DSN_USER_ID
  if (!apiKey || !userId) return res.status(503).json({ ok: false, paid: false, error: 'Payment gateway not configured' })

  try {
    const response = await fetch(`${DSN_BASE}/status/${encodeURIComponent(orderId)}`, {
      headers: {
        'X-API-Key': apiKey,
        'X-User-Id': userId,
      },
    })
    const data: any = await response.json().catch(() => null)
    if (!response.ok || !data) {
      return res.status(502).json({ ok: false, paid: false, error: data?.message || 'Payment gateway unavailable' })
    }

    const paymentStatus = String(data.payment_status || '').toLowerCase()
    const paid = paymentStatus === 'successful'
    const failed = DSN_FAILED.includes(paymentStatus)

    if (paid) {
      const expectedAmount = Number(order?.amount || plan.amount)
      const receivedAmount = Number(data.gross_amount ?? data.amount ?? 0)
      if (receivedAmount && receivedAmount !== expectedAmount) {
        return res.status(400).json({ ok: false, paid: false, error: 'Payment amount mismatch' })
      }
    }

    return finish(paid, (paymentStatus || 'pending').toUpperCase(), failed)
  } catch (e: any) {
    return res.status(502).json({ ok: false, paid: false, error: e?.message || 'Payment gateway unavailable' })
  }
}
