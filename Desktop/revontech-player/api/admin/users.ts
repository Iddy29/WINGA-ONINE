import process from 'node:process'
import { createUser, publicUser } from '../_lib/auth.js'

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Pass')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const supplied = String(req.headers['x-admin-pass'] || '')
  if (supplied !== (process.env.ADMIN_PASSWORD || 'kitonga2025')) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})
  try {
    const user = await createUser(String(body.email || ''), String(body.password || ''), String(body.name || ''))
    return res.json({ ok: true, user: publicUser(user) })
  } catch (e: any) {
    return res.status(400).json({ ok: false, error: e?.message || 'Could not create account' })
  }
}
