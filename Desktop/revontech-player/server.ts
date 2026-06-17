import express from 'express'
import cors from 'cors'
import fetch from 'node-fetch'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DB_PATH = join(__dirname, 'channels.json')
const PORT = process.env.PORT || 3001

const app = express()
app.use(cors())
app.use(express.json())

function loadChannels(): any[] {
  if (!existsSync(DB_PATH)) return []
  return JSON.parse(readFileSync(DB_PATH, 'utf-8'))
}

function saveChannels(data: any[]) {
  writeFileSync(DB_PATH, JSON.stringify(data, null, 2))
}

function autoSeed() {
  if (existsSync(DB_PATH)) return
  const seed = readFileSync(join(__dirname, 'src', 'data', 'seed.ts'), 'utf-8')
  const channels: any[] = []
  let current: any = {}
  for (const line of seed.split('\n')) {
    const mName = line.match(/name:\s*'([^']*)'/)
    const mUrl = line.match(/streamUrl:\s*'([^']*)'/)
    const mCat = line.match(/category:\s*'([^']*)'/)
    const mType = line.match(/linkType:\s*'([^']*)'/)
    const mIcon = line.match(/iconUrl:\s*'([^']*)'/)
    const mKid = line.match(/drmKid:\s*'([^']*)'/)
    const mKey = line.match(/drmKey:\s*'([^']*)'/)
    if (mName) current.name = mName[1]
    if (mUrl) current.streamUrl = mUrl[1]
    if (mCat) current.category = mCat[1]
    if (mType) current.linkType = mType[1]
    if (mIcon) current.iconUrl = mIcon[1]
    if (mKid) current.drmKid = mKid[1]
    if (mKey) current.drmKey = mKey[1]
    if (line.includes('isActive:') && current.name) {
      current.id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      current.isActive = line.includes('true')
      current.requiresPayment = line.includes('requiresPayment: true')
      current.order = 0
      current.visibleOnWebsite = true
      current.hidden = false
      current.createdAt = Date.now()
      channels.push({ ...current })
      current = {}
    }
  }
  saveChannels(channels)
  console.log(`Seeded ${channels.length} channels`)
}

autoSeed()

app.get('/api/channels', (_req, res) => {
  res.json(loadChannels())
})

app.post('/api/channels', (req, res) => {
  const channels = loadChannels()
  const ch = { ...req.body, id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, createdAt: Date.now() }
  channels.push(ch)
  saveChannels(channels)
  res.json(ch)
})

app.put('/api/channels/:id', (req, res) => {
  const channels = loadChannels()
  const idx = channels.findIndex((c: any) => c.id === req.params.id)
  if (idx === -1) return res.status(404).json({ error: 'Not found' })
  channels[idx] = { ...channels[idx], ...req.body }
  saveChannels(channels)
  res.json(channels[idx])
})

app.delete('/api/channels/:id', (req, res) => {
  const channels = loadChannels().filter((c: any) => c.id !== req.params.id)
  saveChannels(channels)
  res.json({ ok: true })
})

app.get('/api/proxy', async (req, res) => {
  const target = req.query.url as string
  if (!target) return res.status(400).json({ error: 'Missing url param' })

  const baseUrl = `/api/proxy?url=`
  const targetBase = target.substring(0, target.lastIndexOf('/') + 1)

  try {
    const resp = await fetch(target, {
      headers: {
        'Origin': 'https://revontechtv.online',
        'Referer': 'https://revontechtv.online/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      redirect: 'follow',
    })
    const contentType = resp.headers.get('content-type') || 'application/octet-stream'
    let body = await resp.buffer()

    if (contentType.includes('mpegurl') || contentType.includes('vnd.apple') || target.endsWith('.m3u8') || target.endsWith('.m3u')) {
      let text = body.toString('utf-8')
      text = text.replace(/^(https?:\/\/[^\s#]+)/gm, (match: string) => {
        if (match.includes('/api/proxy')) return match
        return `${baseUrl}${encodeURIComponent(match)}`
      })
      text = text.replace(/^(?!#)(?!https?:\/\/)(?!\/api\/proxy)([^\s]+)$/gm, (match: string) => {
        if (match.startsWith(baseUrl) || match.includes('/api/proxy')) return match
        const resolved = targetBase + match
        return `${baseUrl}${encodeURIComponent(resolved)}`
      })
      body = Buffer.from(text, 'utf-8')
    }

    res.set('Content-Type', contentType)
    res.set('Access-Control-Allow-Origin', '*')
    res.set('Cache-Control', 'public, max-age=5')
    res.send(body)
  } catch (e: any) {
    res.status(502).json({ error: e.message })
  }
})

app.get('/api/token', (_req, res) => {
  res.json({ token: 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzUxMiJ9.eyJleHAiOjE3Nzc4NDUwMjgsInNpcCI6IjMuMTcyLjUuNDcifQ.snuae7n7AChoZmOaWPh-Pd4RdyC40ZGkbyXi5rmyu1smaFnKHwSaAC4jx_dWPx-06Ed8wEwe7CqvoukqgV_NmA' })
})

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})
