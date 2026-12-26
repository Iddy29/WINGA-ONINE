import { verifyUser, publicUser, signToken } from '../_lib/auth.js'

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})
    const user = await verifyUser(body.email, body.password)
    if (!user) return res.status(401).json({ ok: false, error: 'Invalid email or password' })
    if (user.banned) return res.status(403).json({ ok: false, error: 'Your account has been banned. Please contact support.' })
    return res.json({ ok: true, token: signToken(user), user: publicUser(user) })
  } catch (e: any) {
    return res.status(400).json({ ok: false, error: e?.message || 'Could not sign in' })
  }
}
