import process from 'node:process'
import { Readable } from 'node:stream'

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  const target = String(req.query?.url || '')
  if (!target) return res.status(400).json({ ok: false, error: 'missing url' })
  try {
    const response = await fetch(target, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': '*/*',
      },
      redirect: 'follow',
    })
    res.status(response.status)
    res.setHeader('Content-Type', response.headers.get('content-type') || 'application/octet-stream')
    res.setHeader('X-Probe-Region', process.env.VERCEL_REGION || '')
    const length = response.headers.get('content-length')
    if (length) res.setHeader('Content-Length', length)

    if (response.body) {
      Readable.fromWeb(response.body as any).pipe(res)
    } else {
      res.end()
    }
  } catch (e: any) {
    if (!res.headersSent) res.status(502).json({ ok: false, error: e?.message || 'fetch failed' })
    else res.end()
  }
}
