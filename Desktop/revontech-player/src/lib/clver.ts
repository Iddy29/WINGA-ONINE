import type { Channel } from './types'

export const CLVER_BASE = 'https://clver.store/api/dev'
export const CLVER_DEFAULT_KEY = 'dev_pub_d6f14e5b75fc266a2f203bdfd7d04c8d'

const KEY_STORAGE = 'clver_api_key'

export interface ClverChannel {
  id: string
  name: string
  category: string
  description?: string
  logo?: string
  type?: string
  stream_endpoint: string
}

export interface ClverCatalog {
  ok: boolean
  total: number
  developer?: { name?: string; status?: string }
  channels: ClverChannel[]
}

export interface ClverStream {
  ok: boolean
  channel?: Partial<ClverChannel>
  stream?: {
    playback_url: string
    type?: string
    drm_protected?: boolean
    drm_scheme?: string | null
    drm_license_url?: string | null
    clearkey?: { kid: string; key: string } | null
    expires_in?: number
  }
}

export function getClverKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) || CLVER_DEFAULT_KEY
  } catch {
    return CLVER_DEFAULT_KEY
  }
}

export function setClverKey(key: string): void {
  try {
    localStorage.setItem(KEY_STORAGE, key.trim())
  } catch {
    // ignore storage failures (private mode etc.)
  }
}

async function clverFetch(path: string, key: string): Promise<Response> {
  const url = `${CLVER_BASE}${path}`
  let res = await fetch(url, { headers: { 'X-API-Key': key }, cache: 'no-store' })
  if (res.status === 401) {
    res = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' })
  }
  if (res.status === 401 || res.status === 403) {
    const sep = url.includes('?') ? '&' : '?'
    res = await fetch(`${url}${sep}api_key=${encodeURIComponent(key)}`, { cache: 'no-store' })
  }
  return res
}

export async function fetchClverChannels(apiKey?: string): Promise<ClverCatalog> {
  const key = (apiKey ?? getClverKey()).trim()
  const res = await clverFetch('/channels.php', key)
  const data = await res.json().catch(() => null)
  if (!res.ok || !data || data.ok !== true) {
    throw new Error(data?.error || data?.message || `API returned HTTP ${res.status}`)
  }
  const channels = Array.isArray(data.channels) ? data.channels : []
  return {
    ...data,
    ok: true,
    total: typeof data.total === 'number' ? data.total : channels.length,
    channels,
  }
}

export function isClverEndpoint(url: string): boolean {
  return typeof url === 'string' && url.includes('clver.store/api/dev/stream.php')
}

export function clverChannelId(url: string): string | null {
  try {
    return new URL(url).searchParams.get('id')
  } catch {
    return null
  }
}

export async function resolveClverStream(streamUrlOrId: string, apiKey?: string): Promise<ClverStream> {
  const key = (apiKey ?? getClverKey()).trim()
  const id = isClverEndpoint(streamUrlOrId) ? clverChannelId(streamUrlOrId) : streamUrlOrId
  if (!id) throw new Error('Missing channel id')
  const res = await clverFetch(`/stream.php?id=${encodeURIComponent(id)}`, key)
  const data = await res.json().catch(() => null)
  if (!res.ok || !data || data.ok !== true || !data.stream?.playback_url) {
    throw new Error(data?.error || data?.message || `Stream API returned HTTP ${res.status}`)
  }
  return data as ClverStream
}

const CATEGORY_MAP: Record<string, string> = {
  SPORTS: 'Sport',
  SPORT: 'Sport',
  MOVIES: 'Movie',
  MOVIE: 'Movie',
  MUSIC: 'Music',
  NEWS: 'News',
  KIDS: 'Kids',
  RELIGION: 'Religion',
  GENERAL: 'General',
  LOCAL: 'General',
  ENTERTAINMENT: 'General',
  WILD: 'Wild',
  'FREE CHANNELS': 'FREE CHANNELS',
}

export function mapClverCategory(category: string): string {
  const normalized = (category || '').trim().toUpperCase()
  return CATEGORY_MAP[normalized] || 'General'
}

export function clverToChannel(channel: ClverChannel, order = 0): Omit<Channel, 'id' | 'createdAt'> {
  return {
    name: channel.name,
    streamUrl: channel.stream_endpoint,
    iconUrl: channel.logo || '',
    category: mapClverCategory(channel.category),
    linkType: channel.type === 'dash' ? 'DASH' : 'HLS',
    drmKid: '',
    drmKey: '',
    isActive: true,
    requiresPayment: true,
    order,
    visibleOnWebsite: true,
    hidden: false,
  }
}
