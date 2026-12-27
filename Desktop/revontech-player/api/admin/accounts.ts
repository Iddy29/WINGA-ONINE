import { createUser, listAccounts, publicUser, isValidEmail, normalizeEmail } from '../_lib/auth.js'
import { applyApiHeaders, setCors, parseBody, rateLimit, rateLimitResponse, isAdmin, cleanText } from '../_lib/security.js'

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'GET, POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const authLimit = rateLimit(req, 'admin-auth', 20, 5 * 60 * 1000)
  if (!authLimit.ok) return rateLimitResponse(res, authLimit.retryAfter)
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  if (req.method === 'POST') {
    const body = parseBody(req)
    if (!body) return res.status(400).json({ ok: false, error: 'Invalid request' })
    const email = normalizeEmail(body.email)
    const password = String(body.password || '')
    const name = cleanText(body.name, 80)
    if (!isValidEmail(email) || email.length > 160) return res.status(400).json({ ok: false, error: 'Enter a valid email address' })
    if (password.length < 6 || password.length > 200) return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters' })
    try {
      const user = await createUser(email, password, name)
      return res.json({ ok: true, user: publicUser(user) })
    } catch (e: any) {
      const message = String(e?.message || '')
      return res.status(400).json({ ok: false, error: message.includes('already') ? message : 'Could not create account' })
    }
  }

  try {
    const accounts = await listAccounts()
    return res.json({
      ok: true,
      accounts,
      total: accounts.length,
      paid: accounts.filter((a) => !!a.subscription).length,
      active: accounts.filter((a) => a.active).length,
    })
  } catch (e: any) {
    const message = String(e?.message || e || '')
    const storageUnavailable = /blocked|suspended|quota|forbidden/i.test(message) || /vercel blob/i.test(message)
    return res.status(storageUnavailable ? 503 : 500).json({
      ok: false,
      storageUnavailable,
      error: storageUnavailable
        ? 'Storage is temporarily unavailable: the Vercel Blob store reached its Hobby limit and is suspended. Start the Pro trial or upgrade in Vercel to restore all account data.'
        : 'Could not load accounts',
    })
  }
}
