import { bearerToken, verifyToken, getUser, getSubscription, publicUser } from '../_lib/auth.js'
import { applyApiHeaders, setCors, rateLimit, rateLimitResponse } from '../_lib/security.js'

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'GET, OPTIONS', 'Authorization, Content-Type')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const limit = rateLimit(req, 'me', 120, 60 * 1000)
  if (!limit.ok) return rateLimitResponse(res, limit.retryAfter)

  const payload = verifyToken(bearerToken(req.headers))
  if (!payload) return res.status(401).json({ ok: false, error: 'Not signed in' })

  try {
    const user = await getUser(payload.email)
    if (!user) return res.status(401).json({ ok: false, error: 'Account not found' })
    if (user.banned) return res.status(403).json({ ok: false, error: 'Your account has been banned. Please contact support.' })
    const subscription = await getSubscription(payload.email)
    return res.json({ ok: true, user: publicUser(user), subscription })
  } catch {
    return res.status(500).json({ ok: false, error: 'Could not load account' })
  }
}
