import process from 'node:process'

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
    const buffer = Buffer.from(await response.arrayBuffer())
    res.setHeader('Content-Type', response.headers.get('content-type') || 'application/octet-stream')
    res.setHeader('X-Probe-Region', process.env.VERCEL_REGION || '')
    res.setHeader('X-Probe-Bytes', String(buffer.byteLength))
    return res.status(response.status).send(buffer)
  } catch (e: any) {
    return res.status(502).json({ ok: false, error: e?.message || 'fetch failed' })
  }
}
