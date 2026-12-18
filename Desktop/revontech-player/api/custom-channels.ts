import process from 'node:process'
import { getCustomChannels, saveCustomChannels } from './_lib/auth.js'

function isAdmin(req: any): boolean {
  const supplied = String(req.headers['x-admin-pass'] || '')
  return supplied === (process.env.ADMIN_PASSWORD || 'kitonga2025')
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Pass')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()

  try {
    if (req.method === 'GET') {
      const channels = await getCustomChannels()
      return res.json({ ok: true, channels })
    }

    if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' })

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})

    if (req.method === 'POST') {
      const input = body.channel || body
      if (!input.name || !input.streamUrl) {
        return res.status(400).json({ ok: false, error: 'Channel name and stream URL are required' })
      }
      const channel = {
        ...input,
        id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        createdAt: Date.now(),
      }
      const channels = await getCustomChannels()
      channels.push(channel)
      await saveCustomChannels(channels)
      return res.json({ ok: true, channel })
    }

    if (req.method === 'PUT') {
      const id = String(body.id || body.channel?.id || '')
      if (!id) return res.status(400).json({ ok: false, error: 'Missing channel id' })
      const channels = await getCustomChannels()
      const index = channels.findIndex((c) => c.id === id)
      if (index === -1) return res.status(404).json({ ok: false, error: 'Channel not found' })
      channels[index] = { ...channels[index], ...(body.channel || body), id }
      await saveCustomChannels(channels)
      return res.json({ ok: true, channel: channels[index] })
    }

    if (req.method === 'DELETE') {
      const id = String(body.id || req.query?.id || '')
      if (!id) return res.status(400).json({ ok: false, error: 'Missing channel id' })
      const channels = (await getCustomChannels()).filter((c) => c.id !== id)
      await saveCustomChannels(channels)
      return res.json({ ok: true })
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' })
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || 'Channel storage failed' })
  }
}
