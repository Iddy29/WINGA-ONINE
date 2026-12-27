import { createUser, publicUser, signToken, isValidEmail, normalizeEmail } from '../_lib/auth.js'
import { applyApiHeaders, setCors, parseBody, rateLimit, rateLimitResponse, cleanText } from '../_lib/security.js'

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'POST, OPTIONS', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const limit = rateLimit(req, 'signup', 5, 10 * 60 * 1000)
  if (!limit.ok) return rateLimitResponse(res, limit.retryAfter)

  const body = parseBody(req)
  if (!body) return res.status(400).json({ ok: false, error: 'Invalid request' })

  const email = normalizeEmail(body.email)
  const password = String(body.password || '')
  const name = cleanText(body.name, 80)
  if (!isValidEmail(email) || email.length > 160) {
    return res.status(400).json({ ok: false, error: 'Enter a valid email address' })
  }
  if (password.length < 6 || password.length > 200) {
    return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters' })
  }

  try {
    const user = await createUser(email, password, name)
    return res.json({ ok: true, token: signToken(user), user: publicUser(user) })
  } catch (e: any) {
    const message = String(e?.message || '')
    return res.status(400).json({
      ok: false,
      error: message.includes('already') ? message : 'Could not create account',
    })
  }
}
