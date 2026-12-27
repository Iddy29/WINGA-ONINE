import process from 'node:process'
import { bearerToken, verifyToken, getOrder, getSubscription, saveSubscription, saveOrder, getPlans, effectivePrice, activateSubscriptionForEmail, getPendingOrder, savePendingOrder, clearPendingOrder } from '../_lib/auth.js'
import { applyApiHeaders, setCors, parseBody, rateLimit, rateLimitResponse, isValidOrderId } from '../_lib/security.js'

const DSN_BASE = process.env.DSN_BASE_URL || 'https://www.dsntechnology.co.tz/api/v1'
const DSN_SUCCESS = ['successful', 'success', 'paid', 'completed']
const DSN_FAILED = ['failed', 'cancelled', 'expired', 'rejected']

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'POST, OPTIONS', 'Content-Type, Authorization')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, paid: false, error: 'Method not allowed' })

  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return res.status(401).json({ ok: false, paid: false, error: 'Please sign in first' })

  const limit = rateLimit(req, 'order-status', 120, 60 * 1000, payload.email)
  if (!limit.ok) return rateLimitResponse(res, limit.retryAfter)

  const body = parseBody(req)
  if (!body) return res.status(400).json({ ok: false, paid: false, error: 'Invalid request' })
  const plans = await getPlans()
  const syncMode = body.sync === true || !body.orderId

  if (syncMode) {
    const email = payload.email
    const now = Date.now()
    const existing = await getSubscription(email).catch(() => null)
    if (existing && existing.status === 'SUCCESS' && existing.expiresAt > now) {
      return res.json({
        ok: true,
        paid: true,
        pendingApproval: false,
        status: 'SUCCESS',
        expiresAt: existing.expiresAt,
        subscription: existing,
        orderId: existing.orderId,
        plan: existing.plan,
        phone: existing.phone,
        amount: existing.amount,
      })
    }

    const pointer = await getPendingOrder(email).catch(() => null)
    const pendingSub = existing && existing.status === 'PENDING_APPROVAL' ? existing : null
    const candidateId = pendingSub
      ? String(pendingSub.orderId || '')
      : String(body.orderId || pointer?.orderId || '')

    const pendingResponse = () => {
      const activeUntil = pendingSub && pendingSub.expiresAt > now ? pendingSub.expiresAt : null
      return res.json({
        ok: true,
        paid: false,
        pendingApproval: true,
        processing: false,
        status: 'PENDING_APPROVAL',
        expiresAt: activeUntil,
        subscription: pendingSub,
        orderId: pendingSub?.orderId || candidateId || undefined,
        plan: pendingSub?.plan || undefined,
        phone: pendingSub?.phone || undefined,
        amount: pendingSub?.amount || undefined,
      })
    }

    if (!candidateId || !isValidOrderId(candidateId)) {
      if (pendingSub) return pendingResponse()
      return res.json({ ok: true, paid: false, pendingApproval: false, processing: false, status: 'NONE', expiresAt: null })
    }

    let order: any = null
    try { order = await getOrder(candidateId) } catch { order = null }
    if (!order || (order.email && order.email !== email)) {
      if (pointer?.orderId === candidateId) await clearPendingOrder(email)
      if (pendingSub) return pendingResponse()
      return res.json({ ok: true, paid: false, pendingApproval: false, processing: false, status: 'NONE', expiresAt: null })
    }

    const planId = String(order.plan || '')
    const plan = plans[planId]
    if (!plan) {
      if (pointer?.orderId === candidateId) await clearPendingOrder(email)
      return res.json({ ok: true, paid: false, pendingApproval: false, processing: false, status: 'NONE', expiresAt: null })
    }
    const planAmount = effectivePrice(plan)
    const pendingInfo = {
      orderId: candidateId,
      plan: planId,
      phone: String(order.phone || pointer?.phone || ''),
      amount: Number(order.amount || planAmount),
      network: String(order.network || pointer?.network || ''),
      createdAt: Number(order.createdAt || pointer?.createdAt || now),
    }
    const submitted = Boolean(
      pointer?.orderId === candidateId && pointer?.submittedAt
      || order.status === 'PENDING_APPROVAL'
      || pendingSub,
    )

    const respondPending = () => res.json({
      ok: true,
      paid: false,
      pendingApproval: true,
      processing: false,
      status: 'PENDING_APPROVAL',
      expiresAt: pendingSub && pendingSub.expiresAt > now ? pendingSub.expiresAt : null,
      subscription: pendingSub,
      orderId: candidateId,
      plan: planId,
      phone: pendingInfo.phone,
      amount: pendingInfo.amount,
      pendingOrder: pendingInfo,
    })

    const respondProcessing = () => submitted
      ? respondPending()
      : res.json({
          ok: true,
          paid: false,
          pendingApproval: false,
          processing: true,
          status: 'PROCESSING',
          expiresAt: null,
          orderId: candidateId,
          plan: planId,
          phone: pendingInfo.phone,
          amount: pendingInfo.amount,
          pendingOrder: pendingInfo,
        })

    const respondFailed = async () => {
      if (pointer?.orderId === candidateId) await clearPendingOrder(email)
      return res.json({
        ok: true,
        paid: false,
        pendingApproval: false,
        processing: false,
        failed: true,
        status: 'FAILED',
        expiresAt: null,
        error: 'Payment failed or was cancelled. Please try again.',
      })
    }

    const activate = async () => {
      const already = await getSubscription(email).catch(() => null)
      if (already && already.orderId === candidateId && already.status === 'SUCCESS') return already
      const sub = await activateSubscriptionForEmail(email, {
        plan: planId,
        amount: pendingInfo.amount,
        days: plan.days,
        phone: pendingInfo.phone,
        orderId: candidateId,
      })
      try { await saveOrder(candidateId, { ...order, status: 'SUCCESS', paidAt: Date.now(), expiresAt: sub.expiresAt }) } catch { /* keep order as-is */ }
      await clearPendingOrder(email)
      return sub
    }

    const respondPaid = (sub: any) => res.json({
      ok: true,
      paid: true,
      pendingApproval: false,
      processing: false,
      status: 'SUCCESS',
      expiresAt: sub.expiresAt,
      subscription: sub,
      orderId: candidateId,
      plan: planId,
      phone: pendingInfo.phone,
      amount: pendingInfo.amount,
    })

    if (candidateId.startsWith('demo_')) {
      if (order.demo !== true && process.env.PAYMENTS_DEMO !== '1') return respondFailed()
      const createdAt = Number(candidateId.split('_')[1]) || pendingInfo.createdAt
      if (now - createdAt > 1500) return respondPaid(await activate())
      return respondProcessing()
    }

    const apiKey = process.env.DSN_API_KEY
    const userId = process.env.DSN_USER_ID
    if (!apiKey || !userId) {
      if (submitted) return respondProcessing()
      return res.status(503).json({ ok: false, paid: false, error: 'Payment gateway not configured' })
    }

    try {
      const response = await fetch(`${DSN_BASE}/status/${encodeURIComponent(candidateId)}`, {
        headers: { 'X-API-Key': apiKey, 'X-User-Id': userId },
      })
      const data: any = await response.json().catch(() => null)
      if (!response.ok || !data) {
        if (submitted) return respondProcessing()
        return res.status(502).json({ ok: false, paid: false, error: 'Payment gateway unavailable' })
      }
      const paymentStatus = String(data.payment_status || '').toLowerCase()
      if (DSN_SUCCESS.includes(paymentStatus)) {
        const receivedAmount = Number(data.gross_amount ?? data.amount ?? 0)
        if (receivedAmount && receivedAmount !== pendingInfo.amount) {
          return res.status(400).json({ ok: false, paid: false, error: 'Payment amount mismatch' })
        }
        return respondPaid(await activate())
      }
      if (DSN_FAILED.includes(paymentStatus)) return respondFailed()
      return respondProcessing()
    } catch {
      if (submitted) return respondProcessing()
      return res.status(502).json({ ok: false, paid: false, error: 'Payment gateway unavailable' })
    }
  }

  const orderId = String(body.orderId || '')
  const submitForReview = body.submitForReview === true
  if (!isValidOrderId(orderId)) return res.status(400).json({ ok: false, paid: false, error: 'Invalid order id' })

  let order: any = null
  try { order = await getOrder(orderId) } catch { order = null }
  if (!order) return res.status(404).json({ ok: false, paid: false, error: 'Order not found' })
  if (order.email && order.email !== payload.email) {
    return res.status(403).json({ ok: false, paid: false, error: 'This order belongs to another account' })
  }

  const planId = String(order?.plan || body.plan || '')
  const plan = plans[planId]
  if (!plan) return res.status(400).json({ ok: false, paid: false, error: 'Invalid plan' })

  const planAmount = effectivePrice(plan)

  const submitPending = async (message: string) => {
    const now = Date.now()
    const existing = await getSubscription(payload.email).catch(() => null)
    if (existing && existing.orderId === orderId && existing.status === 'PENDING_APPROVAL') {
      return res.json({
        ok: true,
        paid: false,
        pendingApproval: true,
        status: 'PENDING_APPROVAL',
        expiresAt: null,
        subscription: existing,
        message,
      })
    }

    const activeUntil = existing && existing.status === 'SUCCESS' && existing.expiresAt > now ? existing.expiresAt : 0
    const previousExpiresAt = existing && existing.status === 'SUCCESS' && existing.expiresAt > now
      ? existing.expiresAt
      : existing?.previousExpiresAt
    const pending = {
      email: payload.email,
      plan: planId,
      phone: String(order?.phone || ''),
      orderId,
      amount: Number(order?.amount || planAmount),
      startedAt: now,
      expiresAt: activeUntil,
      status: 'PENDING_APPROVAL',
      updatedAt: now,
      ...(previousExpiresAt ? { previousExpiresAt } : {}),
    }
    await saveSubscription(payload.email, pending)
    if (order) {
      try { await saveOrder(orderId, { ...order, status: 'PENDING_APPROVAL', submittedAt: now }) } catch { /* keep order as-is */ }
    }
    try {
      await savePendingOrder(payload.email, {
        orderId,
        plan: planId,
        phone: String(order?.phone || ''),
        amount: Number(order?.amount || planAmount),
        network: String(order?.network || ''),
        demo: orderId.startsWith('demo_'),
        createdAt: Number(order?.createdAt || now),
        submittedAt: now,
      })
    } catch { /* keep order as-is */ }
    return res.json({
      ok: true,
      paid: false,
      pendingApproval: true,
      status: 'PENDING_APPROVAL',
      expiresAt: null,
      subscription: pending,
      message,
    })
  }

  const clearPointerIfCurrent = async () => {
    try {
      const pointer = await getPendingOrder(payload.email)
      if (pointer?.orderId === orderId) await clearPendingOrder(payload.email)
    } catch { /* ignore */ }
  }

  const finish = async (paid: boolean, status: string, failed = false) => {
    if (!paid) {
      if (failed) await clearPointerIfCurrent()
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
    if (existing && existing.orderId === orderId && existing.status === 'SUCCESS') {
      await clearPointerIfCurrent()
      return res.json({ ok: true, paid: true, pendingApproval: false, status: 'SUCCESS', expiresAt: existing.expiresAt, subscription: existing })
    }

    try {
      const subscription = await activateSubscriptionForEmail(payload.email, {
        plan: planId,
        amount: Number(order?.amount || planAmount),
        days: plan.days,
        phone: String(order?.phone || ''),
        orderId,
      })
      if (order) {
        try { await saveOrder(orderId, { ...order, status: 'SUCCESS', paidAt: Date.now(), expiresAt: subscription.expiresAt }) } catch { /* keep order as-is */ }
      }
      await clearPointerIfCurrent()
      return res.json({ ok: true, paid: true, pendingApproval: false, status: 'SUCCESS', expiresAt: subscription.expiresAt, subscription })
    } catch {
      return submitPending('Payment received. Waiting for admin approval.')
    }
  }

  if (orderId.startsWith('demo_')) {
    if (order.demo !== true && process.env.PAYMENTS_DEMO !== '1') {
      return res.status(400).json({ ok: false, paid: false, error: 'Invalid order id' })
    }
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
      return res.status(502).json({ ok: false, paid: false, error: 'Payment gateway unavailable' })
    }

    const paymentStatus = String(data.payment_status || '').toLowerCase()
    const paid = DSN_SUCCESS.includes(paymentStatus)
    const failed = DSN_FAILED.includes(paymentStatus)

    if (paid) {
      const expectedAmount = Number(order?.amount || planAmount)
      const receivedAmount = Number(data.gross_amount ?? data.amount ?? 0)
      if (receivedAmount && receivedAmount !== expectedAmount) {
        return res.status(400).json({ ok: false, paid: false, error: 'Payment amount mismatch' })
      }
      return finish(true, 'SUCCESS')
    }

    if (failed) {
      return finish(false, (paymentStatus || 'failed').toUpperCase(), true)
    }

    if (submitForReview) {
      return submitPending('Payment submitted for admin approval.')
    }

    return finish(false, (paymentStatus || 'pending').toUpperCase())
  } catch {
    if (submitForReview && order) {
      return submitPending('Payment submitted for admin approval.')
    }
    return res.status(502).json({ ok: false, paid: false, error: 'Payment gateway unavailable' })
  }
}
