export const config = { runtime: 'edge' }

export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      },
    })
  }

  const url = new URL(req.url)
  let target = url.searchParams.get('url')
  let cdntoken = url.searchParams.get('cdntoken') || ''
  if (!cdntoken) cdntoken = process.env.CDN_TOKEN || ''

  // Support path-based URL: /api/proxy/BASE64URL?cdntoken=...
  // Format: /api/proxy/B64ENCODED_FULL_URL or /api/proxy/B64ENCODED_BASE_URL/segment_path
  // The first path segment after /api/proxy/ is base64url-encoded.
  // If there are additional path segments, they're the segment filename.
  const pathAfterProxy = url.pathname.replace(/^\/api\/proxy\/?/, '')

  if (!target && pathAfterProxy && pathAfterProxy.length > 1) {
    // Split the path: first segment is base64url-encoded CDN base, rest is segment path
    const slashIdx = pathAfterProxy.indexOf('/')
    if (slashIdx > 0) {
      // Format: B64BASE/segment_path
      const b64Part = pathAfterProxy.substring(0, slashIdx)
      const segPath = pathAfterProxy.substring(slashIdx + 1)
      try {
        const decodedBase = Buffer.from(b64Part, 'base64url').toString('utf-8')
        target = decodedBase + segPath
      } catch (e) {
        return new Response(`Invalid base64url: ${e.message}`, { status: 400 })
      }
    } else {
      // Format: B64FULLURL (no segment path, the whole URL is encoded)
      try {
        target = Buffer.from(pathAfterProxy, 'base64url').toString('utf-8')
      } catch (e) {
        return new Response(`Invalid base64url: ${e.message}`, { status: 400 })
      }
    }
  }

  if (!target) return new Response('Missing url param', { status: 400 })

  const targetBase = target.substring(0, target.lastIndexOf('/') + 1)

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
    const headers = {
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
      } catch {}
    }

    const resp = await fetch(targetWithToken, {
      headers,
      redirect: 'follow',
    })

    if (!resp.ok) {
      return new Response(`Upstream error: ${resp.status}`, { status: resp.status })
    }

    const ct = resp.headers.get('content-type') || ''
    const isM3u8 = ct.includes('mpegurl') || ct.includes('vnd.apple') || target.endsWith('.m3u8') || target.endsWith('.m3u')
    const isMPD = ct.includes('dash') || ct.includes('mpd') || target.endsWith('.mpd')

    const makeProxyUrl = (cdnUrl) => {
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

      // Strip ALL ContentProtection elements
      text = text.replace(/<ContentProtection[^>]*>[\s\S]*?<\/ContentProtection>/g, '')
      text = text.replace(/<ContentProtection[^>]*\/>/g, '')
      text = text.replace(/<cenc:pssh[^>]*>[\s\S]*?<\/cenc:pssh>/g, '')

      // Re-add ClearKey ContentProtection signaling
      // Find each AdaptationSet, look up its original default_KID, add mp4protection + ClearKey CP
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

      // Rewrite SegmentTemplate attributes to use path-based proxy URLs.
      // Format: /api/proxy/B64(cdnBase)/$RepresentationID$-p=...-init.mp4?cdntoken=TOKEN
      // The = in representation IDs is in the URL path, not query string, so it's safe.
      // Shaka substitutes $RepresentationID$ and $Time$ in the path.
      const cdnBaseB64 = Buffer.from(targetBase).toString('base64url')

      const rewriteTemplateAttr = (attrName, text) => {
        return text.replace(new RegExp(`${attrName}="([^"]+)"`, 'g'), (match, templateValue) => {
          if (templateValue.startsWith('http://') || templateValue.startsWith('https://')) return match
          if (templateValue.startsWith('/api/proxy/')) return match

          let proxyUrl = `/api/proxy/${cdnBaseB64}/${templateValue}`
          if (cdntoken) proxyUrl += `?cdntoken=${cdntoken}`
          return `${attrName}="${proxyUrl}"`
        })
      }

      text = rewriteTemplateAttr('initialization', text)
      text = rewriteTemplateAttr('media', text)

      text = text.replace(/<BaseURL>([^<]+)<\/BaseURL>/g, (match, baseUrl) => {
        if (baseUrl.startsWith('/api/proxy/')) return match
        let fullUrl = baseUrl
        if (!baseUrl.startsWith('http')) {
          fullUrl = baseUrl.startsWith('/') ? targetBase + baseUrl.substring(1) : new URL(baseUrl, target).href
        }
        return `<BaseURL>${makeProxyUrl(fullUrl)}</BaseURL>`
      })

      return new Response(text, {
        headers: {
          'Content-Type': 'application/dash+xml',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Cache-Control': 'public, max-age=5',
        },
      })
    }

    if (isM3u8) {
      let text = await resp.text()
      const lines = text.split('\n')
      const rewritten = lines.map(line => {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) {
          if (trimmed.startsWith('#EXT-X-KEY') && trimmed.includes('URI=')) {
            return trimmed.replace(/URI="([^"]+)"/, (m, uri) => {
              if (uri.includes('/api/proxy/')) return m
              const fullUri = uri.startsWith('http') ? uri : (uri.startsWith('/') ? targetBase + uri.substring(1) : new URL(uri, target).href)
              return `URI="${makeProxyUrl(fullUri)}"`
            })
          }
          return line
        }

        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
          if (trimmed.includes('/api/proxy/')) return line
          return makeProxyUrl(trimmed)
        }

        const fullUrl = trimmed.startsWith('/')
          ? new URL(trimmed.substring(1), target).href
          : new URL(trimmed, target).href
        return makeProxyUrl(fullUrl)
      })

      return new Response(rewritten.join('\n'), {
        headers: {
          'Content-Type': 'application/vnd.apple.mpegurl',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=5',
        },
      })
    }

    // For segments, keys, init segments - pass through
    const body = await resp.arrayBuffer()
    return new Response(body, {
      status: resp.status,
      headers: {
        'Content-Type': ct || 'application/octet-stream',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Cache-Control': 'public, max-age=30',
      },
    })
  } catch (e) {
    return new Response(`Proxy error: ${e.message || e}`, { status: 502 })
  }
}