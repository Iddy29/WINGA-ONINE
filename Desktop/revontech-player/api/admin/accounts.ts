import process from 'node:process'
import { listAccounts } from '../_lib/auth.js'

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Pass')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const supplied = String(req.headers['x-admin-pass'] || '')
  const expected = process.env.ADMIN_PASSWORD || 'kitonga2025'
  if (supplied !== expected) return res.status(401).json({ ok: false, error: 'Unauthorized' })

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
    return res.status(500).json({ ok: false, error: e?.message || 'Could not load accounts' })
  }
}
