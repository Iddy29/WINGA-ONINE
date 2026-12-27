import express from 'express'
import cors from 'cors'
import fetch from 'node-fetch'
import crypto from 'crypto'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { createUser, verifyUser, publicUser, signToken, verifyToken, bearerToken, getUser, getSubscription, saveSubscription, saveOrder, getOrder, listAccounts, SUBSCRIPTION_PLANS, activateSubscriptionForEmail, deactivateSubscription, getCustomChannels, saveCustomChannels, getPlans, effectivePrice, savePlans, setUserBanned } from './api/_lib/auth'

for (const file of ['.env.local', '.env']) {
  try {
    // Load local env files when running the dev server (Node 20.12+).
    ;(process as any).loadEnvFile?.(file)
  } catch {
    // file not present — fine
  }
}

const __dirname = dirname(fileURLToPath(import.meta.url))
const DB_PATH = join(__dirname, 'channels.json')
const PORT = process.env.PORT || 3000

const FIMIPAY_BASE = process.env.FIMIPAY_BASE_URL || 'https://fimipay.com/api/v1'
const FIMIPAY_KEY = process.env.FIMIPAY_SECRET_KEY || ''
const FIMIPAY_WEBHOOK_SECRET = process.env.FIMIPAY_WEBHOOK_SECRET || ''
const DSN_BASE = process.env.DSN_BASE_URL || 'https://www.dsntechnology.co.tz/api/v1'
const DSN_API_KEY = process.env.DSN_API_KEY || ''
const DSN_USER_ID = process.env.DSN_USER_ID || ''
const DSN_SUCCESS = ['successful', 'success', 'paid', 'completed']
const DSN_FAILED = ['failed', 'cancelled', 'expired', 'rejected']
const PAYMENTS_DEMO = process.env.PAYMENTS_DEMO === '1'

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

function normalizePhone(input: string): string | null {
  const digits = String(input || '').replace(/\D/g, '')
  let msisdn = digits
  if (msisdn.startsWith('0') && msisdn.length === 10) msisdn = `255${msisdn.slice(1)}`
  else if (msisdn.length === 9) msisdn = `255${msisdn}`
  if (msisdn.startsWith('255') && msisdn.length === 12) return msisdn
  return null
}

const app = express()
app.use(cors())
app.use('/api/webhooks/fimipay', express.raw({ type: '*/*' }))
app.use(express.json())

function loadChannels(): any[] {
  if (!existsSync(DB_PATH)) return []
  return JSON.parse(readFileSync(DB_PATH, 'utf-8'))
}

function saveChannels(data: any[]) {
  writeFileSync(DB_PATH, JSON.stringify(data, null, 2))
}

function autoSeed() {
  if (existsSync(DB_PATH)) return
  const seed = readFileSync(join(__dirname, 'src', 'data', 'seed.ts'), 'utf-8')
  const channels: any[] = []
  let current: any = {}
  for (const line of seed.split('\n')) {
    const mName = line.match(/name:\s*'([^']*)'/)
    const mUrl = line.match(/streamUrl:\s*'([^']*)'/)
    const mCat = line.match(/category:\s*'([^']*)'/)
    const mType = line.match(/linkType:\s*'([^']*)'/)
    const mIcon = line.match(/iconUrl:\s*'([^']*)'/)
    const mKid = line.match(/drmKid:\s*'([^']*)'/)
    const mKey = line.match(/drmKey:\s*'([^']*)'/)
    if (mName) current.name = mName[1]
    if (mUrl) current.streamUrl = mUrl[1]
    if (mCat) current.category = mCat[1]
    if (mType) current.linkType = mType[1]
    if (mIcon) current.iconUrl = mIcon[1]
    if (mKid) current.drmKid = mKid[1]
    if (mKey) current.drmKey = mKey[1]
    if (line.includes('isActive:') && current.name) {
      current.id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      current.isActive = line.includes('true')
      current.requiresPayment = line.includes('requiresPayment: true')
      current.order = 0
      current.visibleOnWebsite = true
      current.hidden = false
      current.createdAt = Date.now()
      channels.push({ ...current })
      current = {}
    }
  }
  saveChannels(channels)
  console.log(`Seeded ${channels.length} channels`)
}

autoSeed()

app.get('/api/channels', (_req, res) => {
  res.json(loadChannels())
})

app.post('/api/channels', (req, res) => {
  const channels = loadChannels()
  const ch = { ...req.body, id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, createdAt: Date.now() }
  channels.push(ch)
  saveChannels(channels)
  res.json(ch)
})

app.put('/api/channels/:id', (req, res) => {
  const channels = loadChannels()
  const idx = channels.findIndex((c: any) => c.id === req.params.id)
  if (idx === -1) return res.status(404).json({ error: 'Not found' })
  channels[idx] = { ...channels[idx], ...req.body }
  saveChannels(channels)
  res.json(channels[idx])
})

app.delete('/api/channels/:id', (req, res) => {
  const channels = loadChannels().filter((c: any) => c.id !== req.params.id)
  saveChannels(channels)
  res.json({ ok: true })
})

app.get('/api/proxy', async (req, res) => {
  const target = req.query.url as string
  if (!target) return res.status(400).json({ error: 'Missing url param' })

  const baseUrl = `/api/proxy?url=`
  const targetBase = target.substring(0, target.lastIndexOf('/') + 1)

  try {
    const resp = await fetch(target, {
      headers: {
        'Origin': 'https://revontechtv.online',
        'Referer': 'https://revontechtv.online/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      redirect: 'follow',
    })
    const contentType = resp.headers.get('content-type') || 'application/octet-stream'
    let body = await resp.buffer()

    if (contentType.includes('mpegurl') || contentType.includes('vnd.apple') || target.endsWith('.m3u8') || target.endsWith('.m3u')) {
      let text = body.toString('utf-8')
      text = text.replace(/^(https?:\/\/[^\s#]+)/gm, (match: string) => {
        if (match.includes('/api/proxy')) return match
        return `${baseUrl}${encodeURIComponent(match)}`
      })
      text = text.replace(/^(?!#)(?!https?:\/\/)(?!\/api\/proxy)([^\s]+)$/gm, (match: string) => {
        if (match.startsWith(baseUrl) || match.includes('/api/proxy')) return match
        const resolved = targetBase + match
        return `${baseUrl}${encodeURIComponent(resolved)}`
      })
      body = Buffer.from(text, 'utf-8')
    }

    res.set('Content-Type', contentType)
    res.set('Access-Control-Allow-Origin', '*')
    res.set('Cache-Control', 'public, max-age=5')
    res.send(body)
  } catch (e: any) {
    res.status(502).json({ error: e.message })
  }
})

app.get('/api/token', (_req, res) => {
  const token = process.env.CDN_TOKEN || ''
  if (!token) {
    return res.status(503).json({ error: 'CDN_TOKEN not configured on server' })
  }
  res.json({ token })
})

app.post('/api/auth/signup', async (req: any, res: any) => {
  try {
    const user = await createUser(req.body?.email, req.body?.password, req.body?.name)
    res.json({ ok: true, token: signToken(user), user: publicUser(user) })
  } catch (e: any) {
    res.status(400).json({ ok: false, error: e?.message || 'Could not create account' })
  }
})

app.post('/api/auth/login', async (req: any, res: any) => {
  try {
    const user = await verifyUser(req.body?.email, req.body?.password)
    if (!user) return res.status(401).json({ ok: false, error: 'Invalid email or password' })
    if (user.banned) return res.status(403).json({ ok: false, error: 'Your account has been banned. Please contact support.' })
    res.json({ ok: true, token: signToken(user), user: publicUser(user) })
  } catch (e: any) {
    res.status(400).json({ ok: false, error: e?.message || 'Could not sign in' })
  }
})

app.get('/api/auth/me', async (req: any, res: any) => {
  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return res.status(401).json({ ok: false, error: 'Not signed in' })
  try {
    const user = await getUser(payload.email)
    if (!user) return res.status(401).json({ ok: false, error: 'Account not found' })
    if (user.banned) return res.status(403).json({ ok: false, error: 'Your account has been banned. Please contact support.' })
    const subscription = await getSubscription(payload.email)
    res.json({ ok: true, user: publicUser(user), subscription })
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'Could not load account' })
  }
})

app.get('/api/admin/accounts', async (req: any, res: any) => {
  const supplied = String(req.headers['x-admin-pass'] || '')
  const expected = process.env.ADMIN_PASSWORD || 'kitonga2025'
  if (supplied !== expected) return res.status(401).json({ ok: false, error: 'Unauthorized' })
  try {
    const accounts = await listAccounts()
    res.json({
      ok: true,
      accounts,
      total: accounts.length,
      paid: accounts.filter((a) => !!a.subscription).length,
      active: accounts.filter((a) => a.active).length,
    })
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'Could not load accounts' })
  }
})

app.post('/api/admin/ban', async (req: any, res: any) => {
  const supplied = String(req.headers['x-admin-pass'] || '')
  const expected = process.env.ADMIN_PASSWORD || 'kitonga2025'
  if (supplied !== expected) return res.status(401).json({ ok: false, error: 'Unauthorized' })
  const email = String(req.body?.email || '').trim().toLowerCase()
  if (!email) return res.status(400).json({ ok: false, error: 'Missing account email' })
  try {
    const user = await setUserBanned(email, !!req.body?.banned)
    res.json({ ok: true, email: user.email, banned: !!user.banned })
  } catch (e: any) {
    res.status(400).json({ ok: false, error: e?.message || 'Could not update account' })
  }
})

app.post('/api/admin/accounts', async (req: any, res: any) => {
  const supplied = String(req.headers['x-admin-pass'] || '')
  const expected = process.env.ADMIN_PASSWORD || 'kitonga2025'
  if (supplied !== expected) return res.status(401).json({ ok: false, error: 'Unauthorized' })
  try {
    const user = await createUser(String(req.body?.email || ''), String(req.body?.password || ''), String(req.body?.name || ''))
    res.json({ ok: true, user: publicUser(user) })
  } catch (e: any) {
    res.status(400).json({ ok: false, error: e?.message || 'Could not create account' })
  }
})

app.post('/api/admin/subscription', async (req: any, res: any) => {
  const supplied = String(req.headers['x-admin-pass'] || '')
  const expected = process.env.ADMIN_PASSWORD || 'kitonga2025'
  if (supplied !== expected) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  const email = String(req.body?.email || '').trim().toLowerCase()
  if (!email) return res.status(400).json({ ok: false, error: 'Missing account email' })

  try {
    if (String(req.body?.action || 'activate') === 'deactivate') {
      await deactivateSubscription(email)
      return res.json({ ok: true, deactivated: true })
    }
    const planId = String(req.body?.plan || 'week')
    const plan = (await getPlans())[planId]
    if (!plan) return res.status(400).json({ ok: false, error: 'Invalid plan' })
    const subscription = await activateSubscriptionForEmail(email, {
      plan: planId,
      amount: effectivePrice(plan),
      days: plan.days,
      phone: String(req.body?.phone || ''),
    })
    res.json({ ok: true, subscription })
  } catch (e: any) {
    res.status(400).json({ ok: false, error: e?.message || 'Could not update subscription' })
  }
})

app.get('/api/subscriptions/plans', async (_req, res) => {
  const plans = await getPlans()
  res.json({
    ok: true,
    plans: Object.entries(plans).map(([id, plan]) => ({
      id,
      label: plan.label,
      amount: plan.amount,
      days: plan.days,
      offer: plan.offer,
      price: effectivePrice(plan),
    })),
  })
})

app.get('/api/admin/plans', async (req: any, res: any) => {
  const supplied = String(req.headers['x-admin-pass'] || '')
  if (supplied !== (process.env.ADMIN_PASSWORD || 'kitonga2025')) return res.status(401).json({ ok: false, error: 'Unauthorized' })
  try {
    res.json({ ok: true, plans: await getPlans() })
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'Could not load plans' })
  }
})

app.post('/api/admin/plans', async (req: any, res: any) => {
  const supplied = String(req.headers['x-admin-pass'] || '')
  if (supplied !== (process.env.ADMIN_PASSWORD || 'kitonga2025')) return res.status(401).json({ ok: false, error: 'Unauthorized' })
  try {
    await savePlans(req.body?.plans || req.body)
    res.json({ ok: true, plans: await getPlans() })
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'Could not update plans' })
  }
})

app.post('/api/subscriptions/create', async (req: any, res: any) => {
  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return res.status(401).json({ ok: false, error: 'Please sign in first' })

  const planId = String(req.body?.plan || '')
  const phone = normalizePhone(req.body?.phone)
  const plans = await getPlans()
  const plan = plans[planId]
  if (!plan) return res.status(400).json({ ok: false, error: 'Invalid plan' })
  if (!phone) return res.status(400).json({ ok: false, error: 'Enter a valid Tanzanian phone number, e.g. 0712 345 678' })

  const amount = effectivePrice(plan)
  const network = String(req.body?.network || '')
  const networkLabel = NETWORK_LABELS[network] || ''
  const orderId = `winga_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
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

  if (!DSN_API_KEY || !DSN_USER_ID) {
    if (PAYMENTS_DEMO) {
      const demoId = `demo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
      await saveOrder(demoId, { ...baseOrder, orderId: demoId, demo: true })
      return res.json({
        ok: true,
        demo: true,
        orderId: demoId,
        amount,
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
        'X-API-Key': DSN_API_KEY,
        'X-User-Id': DSN_USER_ID,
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
    res.json({
      ok: true,
      demo: false,
      orderId: dsnOrderId,
      amount,
      days: plan.days,
      paymentStatus: data.payment_status || 'processing',
      message: data.message || 'Check your phone to approve the payment.',
    })
  } catch (e: any) {
    res.status(502).json({ ok: false, error: e?.message || 'Payment gateway unavailable' })
  }
})

app.post('/api/subscriptions/status', async (req: any, res: any) => {
  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return res.status(401).json({ ok: false, paid: false, error: 'Please sign in first' })

  const orderId = String(req.body?.orderId || '')
  const submitForReview = req.body?.submitForReview === true
  if (!orderId) return res.status(400).json({ ok: false, paid: false, error: 'Missing order id' })

  let order: any = null
  try { order = await getOrder(orderId) } catch { order = null }
  if (order?.email && order.email !== payload.email) {
    return res.status(403).json({ ok: false, paid: false, error: 'This order belongs to another account' })
  }

  const planId = String(order?.plan || req.body?.plan || '')
  const plans = await getPlans()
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
    if (existing && existing.orderId === orderId && existing.status === 'SUCCESS') {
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
      return res.json({ ok: true, paid: true, pendingApproval: false, status: 'SUCCESS', expiresAt: subscription.expiresAt, subscription })
    } catch {
      return submitPending('Payment received. Waiting for admin approval.')
    }
  }

  if (orderId.startsWith('demo_')) {
    const createdAt = Number(orderId.split('_')[1]) || Date.now()
    const paid = Date.now() - createdAt > 1500
    return finish(paid, paid ? 'SUCCESS' : 'PENDING')
  }

  if (!DSN_API_KEY || !DSN_USER_ID) {
    return res.status(503).json({ ok: false, paid: false, error: 'Payment gateway not configured' })
  }

  try {
    const response = await fetch(`${DSN_BASE}/status/${encodeURIComponent(orderId)}`, {
      headers: {
        'X-API-Key': DSN_API_KEY,
        'X-User-Id': DSN_USER_ID,
      },
    })
    const data: any = await response.json().catch(() => null)
    if (!response.ok || !data) {
      return res.status(502).json({ ok: false, paid: false, error: data?.message || 'Payment gateway unavailable' })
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
  } catch (e: any) {
    if (submitForReview && order) {
      return submitPending('Payment submitted for admin approval.')
    }
    res.status(502).json({ ok: false, paid: false, error: e?.message || 'Payment gateway unavailable' })
  }
})

app.get('/api/custom-channels', async (_req: any, res: any) => {
  try {
    res.json({ ok: true, channels: await getCustomChannels() })
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'Could not load channels' })
  }
})

app.post('/api/custom-channels', async (req: any, res: any) => {
  const supplied = String(req.headers['x-admin-pass'] || '')
  const expected = process.env.ADMIN_PASSWORD || 'kitonga2025'
  if (supplied !== expected) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  const input = req.body?.channel || req.body || {}
  if (!input.name || !input.streamUrl) {
    return res.status(400).json({ ok: false, error: 'Channel name and stream URL are required' })
  }
  try {
    const channel = {
      ...input,
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
    }
    const channels = await getCustomChannels()
    channels.push(channel)
    await saveCustomChannels(channels)
    res.json({ ok: true, channel })
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'Could not save channel' })
  }
})

app.put('/api/custom-channels', async (req: any, res: any) => {
  const supplied = String(req.headers['x-admin-pass'] || '')
  const expected = process.env.ADMIN_PASSWORD || 'kitonga2025'
  if (supplied !== expected) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  const id = String(req.body?.id || req.body?.channel?.id || '')
  if (!id) return res.status(400).json({ ok: false, error: 'Missing channel id' })
  try {
    const channels = await getCustomChannels()
    const index = channels.findIndex((c: any) => c.id === id)
    if (index === -1) return res.status(404).json({ ok: false, error: 'Channel not found' })
    channels[index] = { ...channels[index], ...(req.body?.channel || req.body), id }
    await saveCustomChannels(channels)
    res.json({ ok: true, channel: channels[index] })
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'Could not update channel' })
  }
})

app.delete('/api/custom-channels', async (req: any, res: any) => {
  const supplied = String(req.headers['x-admin-pass'] || '')
  const expected = process.env.ADMIN_PASSWORD || 'kitonga2025'
  if (supplied !== expected) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  const id = String(req.body?.id || req.query?.id || '')
  if (!id) return res.status(400).json({ ok: false, error: 'Missing channel id' })
  try {
    const channels = (await getCustomChannels()).filter((c: any) => c.id !== id)
    await saveCustomChannels(channels)
    res.json({ ok: true })
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'Could not delete channel' })
  }
})

app.post('/api/webhooks/fimipay', (req: any, res: any) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body ? JSON.stringify(req.body) : '')
  const signature = String(req.headers['x-fimipay-signature'] || '')

  if (FIMIPAY_WEBHOOK_SECRET) {
    const expected = crypto.createHmac('sha256', FIMIPAY_WEBHOOK_SECRET).update(raw).digest('hex')
    if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      return res.status(401).json({ ok: false, error: 'Invalid signature' })
    }
  }

  let payload: any = {}
  try { payload = raw.length ? JSON.parse(raw.toString('utf-8')) : {} } catch { payload = {} }
  console.log('[fimipay webhook]', payload.event || payload.status, payload.order_id, payload.payment_status)
  res.json({ ok: true })
})

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})
