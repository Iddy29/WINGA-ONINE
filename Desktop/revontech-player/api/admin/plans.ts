import process from 'node:process'
import { getPlans, savePlans } from '../_lib/auth.js'

function isAdmin(req: any): boolean {
  const supplied = String(req.headers['x-admin-pass'] || '')
  return supplied === (process.env.ADMIN_PASSWORD || 'kitonga2025')
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Pass')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()

  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  try {
    if (req.method === 'GET') {
      const plans = await getPlans()
      return res.json({ ok: true, plans })
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})
      await savePlans(body.plans || body)
      return res.json({ ok: true, plans: await getPlans() })
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' })
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || 'Could not update plans' })
  }
}
