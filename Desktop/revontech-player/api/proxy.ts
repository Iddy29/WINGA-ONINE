import { Readable } from 'node:stream'
import process from 'node:process'
import { verifyToken, bearerToken, getCustomChannels } from './_lib/auth.js'
import { setCors, isAllowedProxyUrl } from './_lib/security.js'

export const config = { maxDuration: 60 }

const FIRESTORE_TOKENS_URL = 'https://firestore.googleapis.com/v1/projects/revontech-6c62d/databases/(default)/documents/tokens'
let cachedCdnToken = ''
let cachedCdnTokenTime = 0
let cachedExtraHosts: string[] = []
let cachedExtraHostsTime = 0

function needsCdnTokenHost(hostname: string): boolean {
  return (
    hostname.endsWith('azamtvltd.co.tz') ||
    hostname.endsWith('secureswiftcontent.com') ||
    hostname.endsWith('zapitv.com') ||
    hostname.endsWith('edgenextcdn.net')
  )
}

async function getServerCdnToken(): Promise<string> {
  if (process.env.CDN_TOKEN) return process.env.CDN_TOKEN
  const now = Date.now()
  if (cachedCdnToken && now - cachedCdnTokenTime < 4 * 60 * 1000) return cachedCdnToken
  try {
    const r = await fetch(FIRESTORE_TOKENS_URL, { cache: 'no-store' })
    const data: any = await r.json().catch(() => null)
    const docs = Array.isArray(data?.documents) ? data.documents : []
    let best = ''
    let bestTs = 0
    for (const doc of docs) {
      const value = doc?.fields?.value?.stringValue || ''
      const tsRaw = doc?.fields?.updated_at?.timestampValue || ''
      const ts = tsRaw ? new Date(tsRaw).getTime() : 0
      if (value && ts >= bestTs) {
        best = value
        bestTs = ts
      }
    }
    cachedCdnToken = best
    cachedCdnTokenTime = now
    return best
  } catch {
    cachedCdnTokenTime = now - 4 * 60 * 1000 + 30000
    return cachedCdnToken
  }
}

async function getExtraAllowedHosts(): Promise<string[]> {
  const now = Date.now()
  if (cachedExtraHostsTime && now - cachedExtraHostsTime < 60 * 1000) return cachedExtraHosts
  try {
    const channels = await getCustomChannels()
    const hosts: string[] = []
    for (const ch of channels) {
      for (const raw of [ch?.streamUrl, ch?.drmLicenseUrl]) {
        try {
          const u = new URL(String(raw || ''))
          if (u.hostname) hosts.push(u.hostname.toLowerCase())
        } catch {
          // ignore invalid URL
        }
      }
    }
    cachedExtraHosts = [...new Set(hosts)]
  } catch {
    cachedExtraHosts = cachedExtraHosts || []
  }
  cachedExtraHostsTime = now
  return cachedExtraHosts
}

async function fetchUpstream(target: string, headers: Record<string, string>): Promise<Response> {
  let lastResponse: Response | null = null
  let lastError: any = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(target, { headers, redirect: 'follow' })
      lastResponse = resp
      if (resp.status < 500) return resp
    } catch (e) {
      lastError = e
    }
    if (attempt < 2) await new Promise((r) => setTimeout(r, 300 * (attempt + 1)))
  }
  if (lastResponse) return lastResponse
  throw lastError || new Error('Upstream failed')
}

export default async function handler(req: any, res: any) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  setCors(req, res, 'GET, OPTIONS', 'Authorization, Range, Content-Type')

  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET') return res.status(405).send('Method not allowed')

  const url = new URL(req.url || '/', 'https://kitonga.digital')
  const token = url.searchParams.get('t') || bearerToken(req.headers)
  const payload = verifyToken(token || '')
  if (!payload) return res.status(401).send('Unauthorized')

  const authQuery = `t=${encodeURIComponent(token || '')}`

  let target = url.searchParams.get('url') || ''
  const pathAfterProxy = url.pathname.replace(/^\/api\/proxy\/?/, '')
  if (target) {
    try {
      const parsed = new URL(target)
      parsed.searchParams.delete('cdntoken')
      target = parsed.href
    } catch {
      return res.status(400).send('Invalid url param')
    }
  }
  if (!target && pathAfterProxy && pathAfterProxy.length > 1) {
    const slashIdx = pathAfterProxy.indexOf('/')
    if (slashIdx > 0) {
      const b64Part = pathAfterProxy.substring(0, slashIdx)
      const segPath = pathAfterProxy.substring(slashIdx + 1)
      try {
        const decodedBase = Buffer.from(b64Part, 'base64url').toString('utf-8')
        target = decodedBase + segPath
      } catch {
        return res.status(400).send('Invalid stream path')
      }
    } else {
      try {
        target = Buffer.from(pathAfterProxy, 'base64url').toString('utf-8')
      } catch {
        return res.status(400).send('Invalid stream path')
      }
    }
  }

  if (!target) return res.status(400).send('Missing url param')

  const extraHosts = await getExtraAllowedHosts()
  let targetUrl: URL
  try {
    targetUrl = new URL(target)
    targetUrl.searchParams.delete('cdntoken')
    target = targetUrl.href
  } catch {
    return res.status(400).send('Invalid stream url')
  }
  if (!isAllowedProxyUrl(target, extraHosts)) return res.status(403).send('Stream host not allowed')

  const hostname = targetUrl.hostname.toLowerCase()
  if (needsCdnTokenHost(hostname)) {
    const cdnToken = await getServerCdnToken()
    if (cdnToken && !targetUrl.searchParams.has('cdntoken')) {
      targetUrl.searchParams.set('cdntoken', cdnToken)
      target = targetUrl.href
    }
  }

  try {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      Accept: '*/*',
    }
    const range = req.headers?.range
    if (range) headers['Range'] = String(range)

    if (hostname.endsWith('azamtvltd.co.tz') || hostname.endsWith('zapitv.com') || hostname.endsWith('edgenextcdn.net') || hostname.endsWith('secureswiftcontent.com') || hostname.endsWith('fastly-edge.com')) {
      headers['Origin'] = 'https://revontechtv.online'
      headers['Referer'] = 'https://revontechtv.online/'
    } else {
      headers['Origin'] = targetUrl.origin
      headers['Referer'] = targetUrl.origin + '/'
    }

    const resp = await fetchUpstream(target, headers)

    if (!resp.ok) {
      return res.status(resp.status === 404 ? 404 : 502).send('Stream unavailable')
    }

    const ct = resp.headers.get('content-type') || ''
    const manifestUrl = resp.url || target
    const isM3u8 = ct.includes('mpegurl') || ct.includes('vnd.apple') || manifestUrl.endsWith('.m3u8') || manifestUrl.endsWith('.m3u')
    const isMPD = ct.includes('dash') || ct.includes('mpd') || manifestUrl.endsWith('.mpd')

    const makeProxyUrl = (cdnUrl: string) => {
      const b64 = Buffer.from(cdnUrl).toString('base64url')
      return `/api/proxy/${b64}?${authQuery}`
    }

    if (isMPD) {
      let text = await resp.text()

      text = text.replace(/<BaseURL>[^<]*<\/BaseURL>/g, '')
      text = text.replace(/<Location[^>]*>[^<]*<\/Location>/g, '')

      const origText = text

      text = text.replace(/<ContentProtection[^>]*>[\s\S]*?<\/ContentProtection>/g, '')
      text = text.replace(/<ContentProtection[^>]*\/>/g, '')
      text = text.replace(/<cenc:pssh[^>]*>[\s\S]*?<\/cenc:pssh>/g, '')

      const origBlocks = origText.match(/<AdaptationSet[^>]*>[\s\S]*?<\/AdaptationSet>/g) || []
      origBlocks.forEach((block) => {
        const kidMatch = block.match(/default_KID="([a-f0-9-]+)"/i)
        if (kidMatch) {
          const kid = kidMatch[1]
          const idMatch = block.match(/id="(\d+)"/)
          const asId = idMatch ? idMatch[1] : ''
          const cpElements = `<ContentProtection schemeIdUri="urn:mpeg:dash:mp4protection:2011" value="cenc" cenc:default_KID="${kid}"/><ContentProtection schemeIdUri="urn:uuid:1077efec-c0b2-4d02-ace3-3c1e52e2fb4b" value="org.w3.clearkey"/>`
          if (asId) {
            text = text.replace(new RegExp(`(<AdaptationSet[^>]*id="${asId}"[^>]*>)`), `$1${cpElements}`)
          }
        }
      })

      const manifestBase = new URL('.', manifestUrl).href
      const originBase = new URL('/', manifestUrl).href

      const rewriteTemplateAttr = (attrName: string, body: string) => {
        return body.replace(new RegExp(`${attrName}="([^"]+)"`, 'g'), (match, templateValue: string) => {
          if (templateValue.startsWith('http://') || templateValue.startsWith('https://')) return match
          if (templateValue.startsWith('/api/proxy/')) return match

          const base = templateValue.startsWith('/') ? originBase : manifestBase
          const segPath = templateValue.startsWith('/') ? templateValue.substring(1) : templateValue
          const baseB64 = Buffer.from(base).toString('base64url')
          return `${attrName}="/api/proxy/${baseB64}/${segPath}?${authQuery}"`
        })
      }

      text = rewriteTemplateAttr('initialization', text)
      text = rewriteTemplateAttr('media', text)

      text = text.replace(/<BaseURL>([^<]+)<\/BaseURL>/g, (match, baseUrl: string) => {
        if (baseUrl.startsWith('/api/proxy/')) return match
        const fullUrl = baseUrl.startsWith('http') ? baseUrl : new URL(baseUrl, manifestUrl).href
        return `<BaseURL>${makeProxyUrl(fullUrl)}</BaseURL>`
      })

      res.setHeader('Content-Type', 'application/dash+xml')
      res.setHeader('Cache-Control', 'private, max-age=5')
      return res.send(text)
    }

    if (isM3u8) {
      const text = await resp.text()
      const lines = text.split('\n')
      const rewritten = lines.map((line) => {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) {
          if (trimmed.startsWith('#EXT-X-KEY') && trimmed.includes('URI=')) {
            return trimmed.replace(/URI="([^"]+)"/, (m, uri: string) => {
              if (uri.includes('/api/proxy/')) return m
              const fullUri = uri.startsWith('http') ? uri : new URL(uri, manifestUrl).href
              return `URI="${makeProxyUrl(fullUri)}"`
            })
          }
          return line
        }

        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
          if (trimmed.includes('/api/proxy/')) return line
          return makeProxyUrl(trimmed)
        }

        return makeProxyUrl(new URL(trimmed, manifestUrl).href)
      })

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl')
      res.setHeader('Cache-Control', 'private, max-age=5')
      return res.send(rewritten.join('\n'))
    }

    res.status(resp.status)
    res.setHeader('Content-Type', ct || 'application/octet-stream')
    res.setHeader('Cache-Control', 'private, max-age=30')
    const length = resp.headers.get('content-length')
    if (length) res.setHeader('Content-Length', length)
    const contentRange = resp.headers.get('content-range')
    if (contentRange) res.setHeader('Content-Range', contentRange)
    const acceptRanges = resp.headers.get('accept-ranges')
    if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges)

    if (resp.body) {
      Readable.fromWeb(resp.body as any).pipe(res)
    } else {
      res.end()
    }
  } catch {
    if (!res.headersSent) return res.status(502).send('Proxy error')
    res.end()
  }
}
