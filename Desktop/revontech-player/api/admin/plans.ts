import { getPlans, savePlans } from '../_lib/auth.js'
import { applyApiHeaders, setCors, parseBody, rateLimit, rateLimitResponse, isAdmin } from '../_lib/security.js'

export default async function handler(req: any, res: any) {
  applyApiHeaders(res)
  setCors(req, res, 'GET, POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const authLimit = rateLimit(req, 'admin-auth', 20, 5 * 60 * 1000)
  if (!authLimit.ok) return rateLimitResponse(res, authLimit.retryAfter)
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  try {
    if (req.method === 'GET') {
      const plans = await getPlans()
      return res.json({ ok: true, plans })
    }

    const body = parseBody(req)
    if (!body) return res.status(400).json({ ok: false, error: 'Invalid request' })
    await savePlans(body.plans || body)
    return res.json({ ok: true, plans: await getPlans() })
  } catch {
    return res.status(500).json({ ok: false, error: 'Could not update plans' })
  }
}
