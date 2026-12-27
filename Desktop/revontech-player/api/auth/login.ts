import { verifyUser, publicUser, signToken, getSubscription, isValidEmail, normalizeEmail } from '../_lib/auth.js'
import { applyApiHeaders, setCors, parseBody, rateLimit, rateLimitResponse } from '../_lib/security.js'

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'POST, OPTIONS', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const body = parseBody(req)
  if (!body) return res.status(400).json({ ok: false, error: 'Invalid request' })

  const email = normalizeEmail(body.email)
  const password = String(body.password || '')
  if (!isValidEmail(email) || !password || password.length > 200) {
    return res.status(401).json({ ok: false, error: 'Invalid email or password' })
  }

  const limit = rateLimit(req, 'login', 10, 5 * 60 * 1000, email)
  if (!limit.ok) return rateLimitResponse(res, limit.retryAfter)

  try {
    const user = await verifyUser(email, password)
    if (!user) return res.status(401).json({ ok: false, error: 'Invalid email or password' })
    if (user.banned) return res.status(403).json({ ok: false, error: 'Your account has been banned. Please contact support.' })
    const subscription = await getSubscription(user.email).catch(() => null)
    return res.json({ ok: true, token: signToken(user), user: publicUser(user), subscription })
  } catch {
    return res.status(400).json({ ok: false, error: 'Could not sign in' })
  }
}
