import express from 'express'
import cors from 'cors'
import fetch from 'node-fetch'
import crypto from 'crypto'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

try {
  // Load local .env when running the dev server (Node 20.12+).
  ;(process as any).loadEnvFile?.()
} catch {
  // no .env file — fine
}

const __dirname = dirname(fileURLToPath(import.meta.url))
const DB_PATH = join(__dirname, 'channels.json')
const PORT = process.env.PORT || 3000

const FIMIPAY_BASE = process.env.FIMIPAY_BASE_URL || 'https://fimipay.com/api/v1'
const FIMIPAY_KEY = process.env.FIMIPAY_SECRET_KEY || ''
const FIMIPAY_WEBHOOK_SECRET = process.env.FIMIPAY_WEBHOOK_SECRET || ''
const PAYMENTS_DEMO = process.env.PAYMENTS_DEMO === '1'

const PLANS: Record<string, { amount: number; days: number }> = {
  day: { amount: 1000, days: 1 },
  week: { amount: 3000, days: 7 },
  month: { amount: 5000, days: 30 },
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

app.get('/api/subscriptions/plans', (_req, res) => {
  res.json(Object.entries(PLANS).map(([id, plan]) => ({ id, ...plan })))
})

app.post('/api/subscriptions/create', async (req: any, res: any) => {
  const planId = String(req.body?.plan || '')
  const plan = PLANS[planId]
  const phone = normalizePhone(req.body?.phone)
  if (!plan) return res.status(400).json({ ok: false, error: 'Invalid plan' })
  if (!phone) return res.status(400).json({ ok: false, error: 'Enter a valid Tanzanian phone number, e.g. 0712 345 678' })

  const orderId = `winga_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

  if (!FIMIPAY_KEY) {
    if (PAYMENTS_DEMO) {
      const demoId = `demo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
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
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${FIMIPAY_KEY}`,
      },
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
      return res.status(502).json({
        ok: false,
        error: data?.message || data?.error || 'Could not start the mobile money payment',
      })
    }
    res.json({
      ok: true,
      demo: false,
      orderId: data.data?.order_id || orderId,
      amount: plan.amount,
      days: plan.days,
      paymentStatus: data.data?.payment_status,
      message: data.message,
    })
  } catch (e: any) {
    res.status(502).json({ ok: false, error: e?.message || 'Payment gateway unavailable' })
  }
})

app.post('/api/subscriptions/status', async (req: any, res: any) => {
  const planId = String(req.body?.plan || '')
  const plan = PLANS[planId]
  const orderId = String(req.body?.orderId || '')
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

  if (!FIMIPAY_KEY) {
    return res.status(503).json({ ok: false, paid: false, error: 'Payment gateway not configured' })
  }

  try {
    const response = await fetch(`${FIMIPAY_BASE}/payment/order_status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${FIMIPAY_KEY}`,
      },
      body: JSON.stringify({ order_id: orderId }),
    })
    const data: any = await response.json().catch(() => null)
    const status = String(data?.data?.payment_status || '').toUpperCase()
    const paid = status === 'SUCCESS'
    res.json({
      ok: true,
      paid,
      status,
      expiresAt: paid ? Date.now() + plan.days * 86400000 : null,
    })
  } catch (e: any) {
    res.status(502).json({ ok: false, paid: false, error: e?.message || 'Payment gateway unavailable' })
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
