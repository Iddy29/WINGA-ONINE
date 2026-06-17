export const config = { runtime: 'edge' }

export default async function handler(req) {
  const url = new URL(req.url)
  const target = url.searchParams.get('url')
  if (!target) return new Response('Missing url param', { status: 400 })

  const targetBase = target.substring(0, target.lastIndexOf('/') + 1)
  const proxyBase = `${url.origin}/api/proxy?url=`

  try {
    const resp = await fetch(target, {
      headers: {
        'Origin': 'https://revontechtv.online',
        'Referer': 'https://revontechtv.online/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      redirect: 'follow',
    })

    if (!resp.ok) {
      return new Response(null, { status: resp.status })
    }

    const ct = resp.headers.get('content-type') || ''
    const isPlaylist = ct.includes('mpegurl') || ct.includes('vnd.apple') || target.endsWith('.m3u8') || target.endsWith('.m3u')

    if (isPlaylist) {
      let text = await resp.text()
      const lines = text.split('\n')
      const rewritten = lines.map(line => {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) return line
        
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
          if (trimmed.includes('/api/proxy')) return line
          return `${proxyBase}${encodeURIComponent(trimmed)}`
        }
        
        const fullUrl = trimmed.startsWith('/') 
          ? new URL(trimmed.substring(1), target).href
          : new URL(trimmed, target).href
        return `${proxyBase}${encodeURIComponent(fullUrl)}`
      })
      
      return new Response(rewritten.join('\n'), {
        headers: {
          'Content-Type': 'application/vnd.apple.mpegurl',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=5',
        },
      })
    }

    const body = await resp.arrayBuffer()
    return new Response(body, {
      status: resp.status,
      headers: {
        'Content-Type': ct || 'application/octet-stream',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=30',
      },
    })
  } catch (e) {
    return new Response(null, { status: 502 })
  }
}
