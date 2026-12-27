import { setUserBanned, isValidEmail, normalizeEmail } from '../_lib/auth.js'
import { applyApiHeaders, setCors, parseBody, rateLimit, rateLimitResponse, isAdmin } from '../_lib/security.js'

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const authLimit = rateLimit(req, 'admin-auth', 20, 5 * 60 * 1000)
  if (!authLimit.ok) return rateLimitResponse(res, authLimit.retryAfter)
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  const body = parseBody(req)
  if (!body) return res.status(400).json({ ok: false, error: 'Invalid request' })
  const email = normalizeEmail(body.email)
  if (!isValidEmail(email) || email.length > 160) return res.status(400).json({ ok: false, error: 'Missing account email' })

  try {
    const user = await setUserBanned(email, !!body.banned)
    return res.json({ ok: true, email: user.email, banned: !!user.banned })
  } catch {
    return res.status(400).json({ ok: false, error: 'Could not update account' })
  }
}
