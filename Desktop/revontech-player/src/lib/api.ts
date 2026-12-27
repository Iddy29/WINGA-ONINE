import type { Channel } from './types'
import { fetchClverChannels, clverToChannel } from './clver'
import { getAuthToken } from './account'
import { getAdminPass } from './auth'

export async function getCdnToken(): Promise<string> {
  return ''
}

export function isTokenExpired(): boolean {
  return false
}

export function setManualToken(_token: string): boolean {
  return false
}

export function getTokenInfo(): { token: string | null; expired: boolean; expiresAt: Date | null; ip: string } {
  return {
    token: null,
    expired: false,
    expiresAt: null,
    ip: 'Managed securely on server',
  }
}

export function onTokenUpdate(_cb: (token: string) => void): void {
  // CDN tokens stay on the server and are never exposed to the browser.
}

export function startTokenRefresh(): () => void {
  return () => {}
}

const CDN_TOKEN_DOMAINS = [
  'azamtvltd.co.tz',
  'zapitv.com',
  'edgenextcdn.net',
  'secureswiftcontent.com',
  'fastly-edge.com',
]

export function needsCdnToken(url: string): boolean {
  return CDN_TOKEN_DOMAINS.some(d => url.includes(d))
}

const CORS_ALLOWED_DOMAINS = [
  'azamtvltd.co.tz',
  'zapitv.com',
]

export function isCorsAllowed(url: string): boolean {
  return CORS_ALLOWED_DOMAINS.some(d => url.includes(d))
}

const IP_RESTRICTED_DOMAINS = [
  'azamtvltd.co.tz',
  'edgenextcdn.net',
]

export function isIpRestricted(url: string): boolean {
  return IP_RESTRICTED_DOMAINS.some(d => url.includes(d))
}

let apiChannelCache: Channel[] | null = null
let apiChannelCacheTime = 0

async function fetchCustomChannels(): Promise<Channel[]> {
  try {
    const headers: Record<string, string> = {}
    const token = getAuthToken()
    if (token) headers.Authorization = `Bearer ${token}`
    const adminPass = getAdminPass()
    if (adminPass) headers['X-Admin-Pass'] = adminPass
    const res = await fetch('/api/custom-channels', { cache: 'no-store', headers })
    if (!res.ok) return []
    const data = await res.json()
    return Array.isArray(data.channels) ? data.channels : []
  } catch {
    return []
  }
}

export async function getChannels(): Promise<Channel[]> {
  const now = Date.now()
  const custom = await fetchCustomChannels()

  let apiChannels: Channel[] = []
  if (apiChannelCache && now - apiChannelCacheTime < 60000) {
    apiChannels = apiChannelCache
  } else {
    try {
      const catalog = await fetchClverChannels()
      if (catalog.ok && catalog.channels.length > 0) {
        apiChannels = catalog.channels.map((channel, index) => ({
          ...clverToChannel(channel, index + 1),
          id: `clver_${channel.id}`,
          createdAt: now,
        }))
        apiChannelCache = apiChannels
        apiChannelCacheTime = now
      }
    } catch {
      // Catalog unavailable — keep custom channels only
    }
  }

  return [...apiChannels, ...custom]
}

export async function addChannel(channel: Omit<Channel, 'id' | 'createdAt'>): Promise<Channel> {
  const res = await fetch('/api/custom-channels', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Admin-Pass': getAdminPass() },
    body: JSON.stringify({ channel }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not add channel (HTTP ${res.status})`)
  return data.channel as Channel
}

export async function updateChannel(id: string, channel: Partial<Channel>): Promise<Channel> {
  const res = await fetch('/api/custom-channels', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Admin-Pass': getAdminPass() },
    body: JSON.stringify({ id, channel }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not update channel (HTTP ${res.status})`)
  return data.channel as Channel
}

export async function deleteChannel(id: string): Promise<void> {
  const res = await fetch(`/api/custom-channels?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'X-Admin-Pass': getAdminPass() },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not delete channel (HTTP ${res.status})`)
}
