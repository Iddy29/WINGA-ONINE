import { Readable } from 'node:stream'

export const config = { maxDuration: 60 }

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
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')

  if (req.method === 'OPTIONS') return res.status(204).end()

  const url = new URL(req.url || '/', 'https://kitonga.digital')
  let target = url.searchParams.get('url') || ''
  let cdntoken = url.searchParams.get('cdntoken') || ''
  if (!cdntoken) cdntoken = process.env.CDN_TOKEN || ''

  const pathAfterProxy = url.pathname.replace(/^\/api\/proxy\/?/, '')
  if (!target && pathAfterProxy && pathAfterProxy.length > 1) {
    const slashIdx = pathAfterProxy.indexOf('/')
    if (slashIdx > 0) {
      const b64Part = pathAfterProxy.substring(0, slashIdx)
      const segPath = pathAfterProxy.substring(slashIdx + 1)
      try {
        const decodedBase = Buffer.from(b64Part, 'base64url').toString('utf-8')
        target = decodedBase + segPath
      } catch (e: any) {
        return res.status(400).send(`Invalid base64url: ${e.message}`)
      }
    } else {
      try {
        target = Buffer.from(pathAfterProxy, 'base64url').toString('utf-8')
      } catch (e: any) {
        return res.status(400).send(`Invalid base64url: ${e.message}`)
      }
    }
  }

  if (!target) return res.status(400).send('Missing url param')

  const needsCdnToken = cdntoken && (
    target.includes('azamtvltd.co.tz') ||
    target.includes('secureswiftcontent.com') ||
    target.includes('zapitv.com') ||
    target.includes('edgenextcdn.net')
  )

  const targetWithToken = needsCdnToken && !target.includes('cdntoken=')
    ? `${target}${target.includes('?') ? '&' : '?'}cdntoken=${cdntoken}`
    : target

  try {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    }

    if (target.includes('azamtvltd.co.tz') || target.includes('zapitv.com') || target.includes('edgenextcdn.net')) {
      headers['Origin'] = 'https://revontechtv.online'
      headers['Referer'] = 'https://revontechtv.online/'
    } else if (target.includes('secureswiftcontent.com') || target.includes('fastly-edge.com')) {
      headers['Origin'] = 'https://revontechtv.online'
      headers['Referer'] = 'https://revontechtv.online/'
    } else {
      try {
        const targetOrigin = new URL(target).origin
        headers['Origin'] = targetOrigin
        headers['Referer'] = targetOrigin + '/'
      } catch {
        // ignore malformed URLs
      }
    }

    const resp = await fetchUpstream(targetWithToken, headers)

    if (!resp.ok) {
      return res.status(resp.status).send(`Upstream error: ${resp.status}`)
    }

    const ct = resp.headers.get('content-type') || ''
    const manifestUrl = resp.url || target
    const isM3u8 = ct.includes('mpegurl') || ct.includes('vnd.apple') || target.endsWith('.m3u8') || target.endsWith('.m3u')
    const isMPD = ct.includes('dash') || ct.includes('mpd') || target.endsWith('.mpd')

    const makeProxyUrl = (cdnUrl: string) => {
      const b64 = Buffer.from(cdnUrl).toString('base64url')
      let proxyUrl = `/api/proxy/${b64}`
      if (cdntoken) proxyUrl += `?cdntoken=${cdntoken}`
      return proxyUrl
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
          let proxyUrl = `/api/proxy/${baseB64}/${segPath}`
          if (cdntoken) proxyUrl += `?cdntoken=${cdntoken}`
          return `${attrName}="${proxyUrl}"`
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
      res.setHeader('Cache-Control', 'public, max-age=5')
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
      res.setHeader('Cache-Control', 'public, max-age=5')
      return res.send(rewritten.join('\n'))
    }

    res.status(resp.status)
    res.setHeader('Content-Type', ct || 'application/octet-stream')
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300')
    const length = resp.headers.get('content-length')
    if (length) res.setHeader('Content-Length', length)

    if (resp.body) {
      Readable.fromWeb(resp.body as any).pipe(res)
    } else {
      res.end()
    }
  } catch (e: any) {
    if (!res.headersSent) return res.status(502).send(`Proxy error: ${e?.message || e}`)
    res.end()
  }
}
