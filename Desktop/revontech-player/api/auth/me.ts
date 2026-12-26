import { bearerToken, verifyToken, getUser, getSubscription, publicUser } from '../_lib/auth.js'

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return res.status(401).json({ ok: false, error: 'Not signed in' })

  try {
    const user = await getUser(payload.email)
    if (!user) return res.status(401).json({ ok: false, error: 'Account not found' })
    if (user.banned) return res.status(403).json({ ok: false, error: 'Your account has been banned. Please contact support.' })
    const subscription = await getSubscription(payload.email)
    return res.json({ ok: true, user: publicUser(user), subscription })
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || 'Could not load account' })
  }
}
