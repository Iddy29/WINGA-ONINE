import crypto from 'node:crypto'
import process from 'node:process'

const DEFAULT_ORIGINS = [
  'https://kitonga.digital',
  'https://www.kitonga.digital',
  'https://kitonga.tv',
  'https://www.kitonga.tv',
  'http://localhost:5173',
  'http://localhost:3000',
]

const STREAM_HOST_SUFFIXES = [
  'azamtvltd.co.tz',
  'zapitv.com',
  'edgenextcdn.net',
  'secureswiftcontent.com',
  'fastly-edge.com',
  'akamaihd.net',
  'aiv-cdn.net',
  'cloudfront.net',
  'amagi.tv',
  'skygo.mn',
  'oha.to',
  'trexlive.me',
  'gogo8k.me',
  '1tv41.icu',
  'clver.store',
  'castr.net',
  'goliveafrica.media',
  'royalibox.com',
  'abcnews.com',
  'technologycloud.eu',
  'great-pro.cc',
]

export function allowedOrigins(): string[] {
  const extra = String(process.env.APP_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return [...DEFAULT_ORIGINS, ...extra]
}

export function applyApiHeaders(res: any): void {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
}

export function setCors(
  req: any,
  res: any,
  methods = 'POST, GET, OPTIONS',
  headers = 'Content-Type, Authorization, X-Admin-Pass',
): void {
  const origin = String(req.headers?.origin || '')
  if (origin && allowedOrigins().includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Access-Control-Allow-Headers', headers)
  res.setHeader('Access-Control-Allow-Methods', methods)
}

export function safeEqual(a: unknown, b: unknown): boolean {
  const left = Buffer.from(String(a ?? ''), 'utf8')
  const right = Buffer.from(String(b ?? ''), 'utf8')
  if (!left.length || left.length !== right.length) return false
  try {
    return crypto.timingSafeEqual(left, right)
  } catch {
    return false
  }
}

export function getAdminPassword(): string {
  const configured = process.env.ADMIN_PASSWORD || ''
  if (configured) return configured
  return process.env.NODE_ENV === 'production' ? '' : 'kitonga2025'
}

export function isAdmin(req: any): boolean {
  const expected = getAdminPassword()
  if (!expected) return false
  const supplied = String(req.headers?.['x-admin-pass'] || '')
  if (!supplied) return false
  return safeEqual(supplied, expected)
}

export function clientIp(req: any): string {
  const forwarded = String(req.headers?.['x-forwarded-for'] || '')
  const first = forwarded.split(',')[0]?.trim()
  if (first) return first
  const real = String(req.headers?.['x-real-ip'] || '').trim()
  if (real) return real
  return String(req.socket?.remoteAddress || req.connection?.remoteAddress || 'unknown')
}

interface Bucket {
  count: number
  reset: number
}

const buckets = new Map<string, Bucket>()

export function rateLimit(
  req: any,
  name: string,
  limit: number,
  windowMs: number,
  extraKey = '',
): { ok: boolean; retryAfter: number } {
  const now = Date.now()
  if (buckets.size > 10000) {
    for (const [key, bucket] of buckets) {
      if (bucket.reset <= now) buckets.delete(key)
    }
  }
  const key = `${name}:${clientIp(req)}:${extraKey}`
  const current = buckets.get(key)
  if (!current || current.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs })
    return { ok: true, retryAfter: 0 }
  }
  current.count += 1
  if (current.count > limit) {
    return { ok: false, retryAfter: Math.max(1000, current.reset - now) }
  }
  return { ok: true, retryAfter: 0 }
}

export function rateLimitResponse(res: any, retryAfter: number) {
  res.setHeader('Retry-After', String(Math.max(1, Math.ceil(retryAfter / 1000))))
  return res.status(429).json({ ok: false, error: 'Too many requests. Please try again later.' })
}

export function parseBody(req: any, maxBytes = 30000): Record<string, any> | null {
  try {
    const raw = req.body
    if (raw == null) return {}
    if (typeof raw === 'string') {
      if (Buffer.byteLength(raw, 'utf8') > maxBytes) return null
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
    }
    if (typeof raw === 'object' && !Array.isArray(raw)) {
      try {
        if (Buffer.byteLength(JSON.stringify(raw), 'utf8') > maxBytes) return null
      } catch {
        return null
      }
      return raw
    }
    return null
  } catch {
    return null
  }
}

export function isValidOrderId(value: string): boolean {
  return /^[A-Za-z0-9_-]{4,90}$/.test(value)
}

export function cleanText(value: unknown, maxLength: number): string {
  return String(value ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength)
}

export function isSafeHttpUrl(value: unknown): boolean {
  try {
    const url = new URL(String(value || ''))
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
    if (url.username || url.password) return false
    return url.href.length <= 2000
  } catch {
    return false
  }
}

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!host) return true
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true
  if (host === 'metadata.google.internal') return true
  if (host.includes(':')) {
    return host === '::1' || host === '::' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')
  }
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false
  const parts = host.split('.').map((n) => Number(n))
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true
  const [a, b] = parts
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  )
}

export function isPublicHttpUrl(value: unknown): boolean {
  if (!isSafeHttpUrl(value)) return false
  try {
    const url = new URL(String(value))
    return !isPrivateHostname(url.hostname)
  } catch {
    return false
  }
}

export function isAllowedProxyUrl(target: string, extraHosts: string[] = []): boolean {
  let url: URL
  try {
    url = new URL(target)
  } catch {
    return false
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (url.username || url.password) return false
  if (url.href.length > 2000) return false
  const host = url.hostname.toLowerCase()
  if (isPrivateHostname(host)) return false
  if (extraHosts.includes(host)) return true
  return STREAM_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith('.' + suffix))
}
