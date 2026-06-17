export const config = { runtime: 'edge' }

const API_KEY = 'AIzaSyANWodzlGTb1S7FrbG5aTbYeca6E-gxeSk'
const RTDB = 'https://tweve-stream-default-rtdb.firebaseio.com'

let cachedToken: string | null = null
let cachedAt = 0

async function getFirebaseToken(): Promise<string> {
  if (cachedToken && Date.now() - cachedAt < 3600000) return cachedToken

  const signUp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true }),
  })
  const auth = await signUp.json() as any
  const idToken = auth.idToken

  const tokenResp = await fetch(`${RTDB}/token.json?auth=${idToken}`)
  if (tokenResp.ok) {
    const data = await tokenResp.json() as any
    cachedToken = typeof data === 'string' ? data : data?.token || data?.value || ''
    cachedAt = Date.now()
    return cachedToken
  }

  return ''
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url)
  const target = url.searchParams.get('url')
  if (!target) return new Response('Missing url param', { status: 400 })

  const cdnToken = await getFirebaseToken()
  const fetchUrl = cdnToken ? `${target}${target.includes('?') ? '&' : '?'}cdntoken=${cdnToken}` : target

  const targetBase = target.substring(0, target.lastIndexOf('/') + 1)
  const proxyBase = `${url.origin}/api/proxy?url=`

  try {
    const resp = await fetch(fetchUrl, {
      headers: {
        'Origin': 'https://revontechtv.online',
        'Referer': 'https://revontechtv.online/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      redirect: 'follow',
    })

    const ct = resp.headers.get('content-type') || 'application/octet-stream'
    const isPlaylist = ct.includes('mpegurl') || ct.includes('vnd.apple') || target.endsWith('.m3u8') || target.endsWith('.m3u')

    if (isPlaylist) {
      let text = await resp.text()
      text = text.replace(/^(https?:\/\/[^\s#]+)/gm, (m: string) => {
        if (m.includes('/api/proxy')) return m
        return `${proxyBase}${encodeURIComponent(m)}`
      })
      text = text.replace(/^(?!#)(?!https?:\/\/)(?!\/api\/proxy)([^\s]+)$/gm, (m: string) => {
        if (m.includes('/api/proxy')) return m
        return `${proxyBase}${encodeURIComponent(targetBase + m)}`
      })
      return new Response(text, {
        headers: {
          'Content-Type': ct,
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=5',
        },
      })
    }

    const body = await resp.arrayBuffer()
    return new Response(body, {
      status: resp.status,
      headers: {
        'Content-Type': ct,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=10',
      },
    })
  } catch (e: any) {
    return new Response(`Proxy error: ${e.message || e}`, { status: 502 })
  }
}
