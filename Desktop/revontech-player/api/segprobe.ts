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
    const buffer = await response.arrayBuffer()
    return res.status(response.status).json({
      ok: response.ok,
      status: response.status,
      contentType: response.headers.get('content-type'),
      bytes: buffer.byteLength,
      region: process.env.VERCEL_REGION || '',
    })
  } catch (e: any) {
    return res.status(502).json({ ok: false, error: e?.message || 'fetch failed' })
  }
}
