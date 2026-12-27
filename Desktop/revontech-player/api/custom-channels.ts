import process from 'node:process'
import {
  bearerToken,
  verifyToken,
  getUser,
  getSubscription,
  getCustomChannels,
  saveCustomChannels,
} from './_lib/auth.js'
import {
  applyApiHeaders,
  setCors,
  parseBody,
  rateLimit,
  rateLimitResponse,
  isAdmin,
  isPublicHttpUrl,
  cleanText,
} from './_lib/security.js'

const CLVER_BASE = 'https://clver.store/api/dev'
const CLVER_FALLBACK_KEY = 'dev_pub_d6f14e5b75fc266a2f203bdfd7d04c8d'

function clverKey(): string {
  return process.env.CLVER_API_KEY || CLVER_FALLBACK_KEY
}

function clverEndpointId(url: unknown): string | null {
  try {
    const parsed = new URL(String(url || ''))
    if (!parsed.href.includes('clver.store/api/dev/stream.php')) return null
    return parsed.searchParams.get('id')
  } catch {
    return null
  }
}

async function clverFetch(pathname: string): Promise<Response> {
  const key = clverKey()
  const url = `${CLVER_BASE}${pathname}`
  let res = await fetch(url, { headers: { 'X-API-Key': key }, cache: 'no-store' })
  if (res.status === 401) {
    res = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' })
  }
  if (res.status === 401 || res.status === 403) {
    const sep = url.includes('?') ? '&' : '?'
    res = await fetch(`${url}${sep}api_key=${encodeURIComponent(key)}`, { cache: 'no-store' })
  }
  return res
}

async function activeSubscriber(req: any): Promise<{ email: string } | null> {
  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return null
  try {
    const user = await getUser(payload.email)
    if (!user || user.banned) return null
    const sub = await getSubscription(payload.email)
    const active = !!sub
      && (sub.status === 'SUCCESS' || sub.status === 'PENDING_APPROVAL')
      && sub.expiresAt > Date.now()
    return active ? { email: payload.email } : null
  } catch {
    return null
  }
}

async function signedInUser(req: any): Promise<{ email: string } | null> {
  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return null
  try {
    const user = await getUser(payload.email)
    if (!user || user.banned) return null
    return { email: payload.email }
  } catch {
    return null
  }
}

function sanitizeChannel(input: any, existing?: any) {
  const base = existing || {}
  const src = input && typeof input === 'object' ? input : {}
  const linkType = ['HLS', 'DASH', 'DRM'].includes(String(src.linkType)) ? String(src.linkType) : (base.linkType || 'HLS')
  const streamUrl = src.streamUrl !== undefined ? String(src.streamUrl || '').trim() : (base.streamUrl || '')
  const iconUrl = src.iconUrl !== undefined ? String(src.iconUrl || '').trim() : (base.iconUrl || '')
  const drmKid = src.drmKid !== undefined ? String(src.drmKid || '').trim() : (base.drmKid || '')
  const drmKey = src.drmKey !== undefined ? String(src.drmKey || '').trim() : (base.drmKey || '')
  return {
    id: base.id || src.id,
    createdAt: base.createdAt || src.createdAt || Date.now(),
    name: cleanText(src.name !== undefined ? src.name : base.name, 120),
    category: cleanText(src.category !== undefined ? src.category : base.category, 40) || 'General',
    linkType,
    streamUrl,
    iconUrl,
    drmKid: /^[a-fA-F0-9]{0,64}$/.test(drmKid) ? drmKid : '',
    drmKey: /^[a-fA-F0-9]{0,64}$/.test(drmKey) ? drmKey : '',
    isActive: src.isActive !== undefined ? !!src.isActive : (base.isActive !== false),
    requiresPayment: src.requiresPayment !== undefined ? !!src.requiresPayment : !!base.requiresPayment,
    visibleOnWebsite: src.visibleOnWebsite !== undefined ? !!src.visibleOnWebsite : (base.visibleOnWebsite !== false),
    hidden: src.hidden !== undefined ? !!src.hidden : !!base.hidden,
    order: Number.isFinite(Number(src.order)) ? Number(src.order) : (Number(base.order) || 0),
    nativeHls: src.nativeHls !== undefined ? !!src.nativeHls : !!base.nativeHls,
  }
}

function validateChannelInput(input: any): string | null {
  if (!input || typeof input !== 'object') return 'Invalid channel data'
  if (input.name !== undefined && (!cleanText(input.name, 120))) return 'Channel name is required'
  if (input.streamUrl !== undefined && input.streamUrl !== '' && !isPublicHttpUrl(input.streamUrl)) {
    return 'Enter a valid public http(s) stream URL'
  }
  if (input.iconUrl && !isPublicHttpUrl(input.iconUrl)) return 'Enter a valid public http(s) icon URL'
  if (input.linkType !== undefined && !['HLS', 'DASH', 'DRM'].includes(String(input.linkType))) return 'Invalid link type'
  return null
}

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'GET, POST, PUT, DELETE, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()

  try {
    if (req.method === 'GET') {
      const catalogRequest = String(req.query?.clverCatalog || '') === '1'
      if (catalogRequest) {
        const limit = rateLimit(req, 'clver-catalog', 60, 60 * 1000)
        if (!limit.ok) return rateLimitResponse(res, limit.retryAfter)
        const admin = isAdmin(req)
        if (!admin && !(await signedInUser(req))) {
          return res.status(401).json({ ok: false, error: 'Please sign in first' })
        }
        const upstream = await clverFetch('/channels.php')
        const data: any = await upstream.json().catch(() => null)
        if (!upstream.ok || !data) return res.status(502).json({ ok: false, error: 'Channel catalog unavailable' })
        return res.json(data)
      }

      const streamRequest = String(req.query?.clverStream || '')
      if (streamRequest) {
        const limit = rateLimit(req, 'clver-stream', 60, 60 * 1000)
        if (!limit.ok) return rateLimitResponse(res, limit.retryAfter)
        const subscriber = await activeSubscriber(req)
        if (!subscriber) {
          const user = await signedInUser(req)
          return res.status(user ? 403 : 401).json({
            ok: false,
            error: user ? 'An active subscription is required to watch this channel' : 'Please sign in first',
          })
        }
        const id = cleanText(streamRequest, 100)
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return res.status(400).json({ ok: false, error: 'Invalid channel id' })
        const upstream = await clverFetch(`/stream.php?id=${encodeURIComponent(id)}`)
        const data: any = await upstream.json().catch(() => null)
        if (!upstream.ok || !data) return res.status(502).json({ ok: false, error: 'Stream unavailable' })
        return res.json(data)
      }

      const limit = rateLimit(req, 'channels-list', 120, 60 * 1000)
      if (!limit.ok) return rateLimitResponse(res, limit.retryAfter)

      const channels = await getCustomChannels()
      const admin = isAdmin(req)
      const subscriber = admin ? null : await activeSubscriber(req)
      if (!admin && !subscriber) {
        const sanitized = channels.map((channel: any) => {
          const clverId = clverEndpointId(channel?.streamUrl)
          if (channel?.requiresPayment === false || clverId) {
            return { ...channel, drmKid: '', drmKey: '' }
          }
          return { ...channel, streamUrl: '', drmKid: '', drmKey: '', protected: true }
        })
        return res.json({ ok: true, channels: sanitized })
      }
      return res.json({ ok: true, channels })
    }

    const authLimit = rateLimit(req, 'admin-auth', 20, 5 * 60 * 1000)
    if (!authLimit.ok) return rateLimitResponse(res, authLimit.retryAfter)
    if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' })

    const body = parseBody(req, 60000)
    if (!body) return res.status(400).json({ ok: false, error: 'Invalid request' })

    if (req.method === 'POST') {
      const input = body.channel || body
      if (!cleanText(input?.name, 120) || !input?.streamUrl) {
        return res.status(400).json({ ok: false, error: 'Channel name and stream URL are required' })
      }
      const invalid = validateChannelInput(input)
      if (invalid) return res.status(400).json({ ok: false, error: invalid })
      const now = Date.now()
      const channel = sanitizeChannel({
        ...input,
        id: `custom_${now}_${Math.random().toString(36).slice(2, 8)}`,
        createdAt: now,
      })
      const channels = await getCustomChannels()
      channels.push(channel)
      await saveCustomChannels(channels)
      return res.json({ ok: true, channel })
    }

    if (req.method === 'PUT') {
      const id = cleanText(body.id || body.channel?.id || '', 120)
      if (!id) return res.status(400).json({ ok: false, error: 'Missing channel id' })
      const invalid = validateChannelInput(body.channel || body)
      if (invalid) return res.status(400).json({ ok: false, error: invalid })
      const channels = await getCustomChannels()
      const index = channels.findIndex((c) => c.id === id)
      if (index === -1) return res.status(404).json({ ok: false, error: 'Channel not found' })
      channels[index] = sanitizeChannel({ ...(body.channel || body), id }, channels[index])
      await saveCustomChannels(channels)
      return res.json({ ok: true, channel: channels[index] })
    }

    if (req.method === 'DELETE') {
      const id = cleanText(body.id || req.query?.id || req.query?.id, 120)
      if (!id) return res.status(400).json({ ok: false, error: 'Missing channel id' })
      const channels = (await getCustomChannels()).filter((c) => c.id !== id)
      await saveCustomChannels(channels)
      return res.json({ ok: true })
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' })
  } catch {
    return res.status(500).json({ ok: false, error: 'Channel request failed' })
  }
}
