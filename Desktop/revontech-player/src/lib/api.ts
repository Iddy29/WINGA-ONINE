import type { Channel } from './types'
import { fetchClverChannels, clverToChannel } from './clver'
import { getChannelSource } from './source'

const RTDB_URL = 'https://tweve-stream-default-rtdb.firebaseio.com'
const FIRESTORE_URL = 'https://firestore.googleapis.com/v1/projects/revontech-6c62d/databases/(default)/documents/tokens'

let cachedToken: string | null = null
let tokenExpiryTime = 0
let tokenIsExpired = false
let refreshTimer: ReturnType<typeof setInterval> | null = null
let onTokenRefreshed: ((token: string) => void) | null = null

function decodeJwtPayload(token: string): { exp?: number; sip?: string; [k: string]: any } | null {
  try {
    const parts = token.split('.')
    if (parts.length < 2) return null
    let payload = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    while (payload.length % 4) payload += '='
    return JSON.parse(atob(payload))
  } catch { return null }
}

async function fetchFirestoreToken(): Promise<{ value: string; ts: number } | null> {
  try {
    const r = await fetch(FIRESTORE_URL, { cache: 'no-store' })
    const data = await r.json()
    if (data && data.documents && data.documents.length > 0) {
      const docs = data.documents.map((doc: any) => {
        const fields = doc.fields
        const value = fields?.value?.stringValue || ''
        const updatedAt = fields?.updated_at?.timestampValue || ''
        return { value, ts: updatedAt ? new Date(updatedAt).getTime() : 0 }
      })
      docs.sort((a: any, b: any) => b.ts - a.ts)
      if (docs[0].value) return docs[0]
    }
  } catch {}
  return null
}

async function fetchRtdbToken(): Promise<{ value: string; ts: number } | null> {
  try {
    const r = await fetch(`${RTDB_URL}/tokens/global.json`, { cache: 'no-store' })
    const data = await r.json()
    if (data && data.value) {
      return { value: data.value, ts: data.updatedAt || 0 }
    }
  } catch {}
  return null
}

async function fetchServerToken(): Promise<{ value: string; ts: number } | null> {
  try {
    const r = await fetch('/api/token', { cache: 'no-store' })
    if (!r.ok) return null
    const data = await r.json()
    if (data && data.token) {
      return { value: data.token, ts: Date.now() }
    }
  } catch {}
  return null
}

function isTokenValid(token: string): boolean {
  const payload = decodeJwtPayload(token)
  if (!payload || !payload.exp) return false
  return (Number(payload.exp) * 1000) > Date.now()
}

async function refreshToken(): Promise<string> {
  const [fsResult, rtdbResult, serverResult] = await Promise.all([fetchFirestoreToken(), fetchRtdbToken(), fetchServerToken()])

  const candidates: { value: string; ts: number; source: string }[] = []
  if (serverResult && serverResult.value && isTokenValid(serverResult.value)) {
    candidates.push({ value: serverResult.value, ts: serverResult.ts, source: 'server' })
  }
  if (fsResult && fsResult.value && isTokenValid(fsResult.value)) {
    candidates.push({ value: fsResult.value, ts: fsResult.ts, source: 'firestore' })
  }
  if (rtdbResult && rtdbResult.value && isTokenValid(rtdbResult.value)) {
    candidates.push({ value: rtdbResult.value, ts: rtdbResult.ts, source: 'rtdb' })
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.ts - a.ts)
    cachedToken = candidates[0].value
    const payload = decodeJwtPayload(cachedToken!)
    if (payload && payload.exp) {
      const expMs = Number(payload.exp) * 1000
      tokenIsExpired = Date.now() > expMs
      tokenExpiryTime = expMs - 60000
    } else {
      tokenExpiryTime = Date.now() + 300000
      tokenIsExpired = false
    }
    if (onTokenRefreshed) onTokenRefreshed(cachedToken!)
    return cachedToken!
  }

  const anyServer = serverResult?.value ? serverResult.value : null
  const anyFs = fsResult?.value ? fsResult.value : null
  const anyRtdb = rtdbResult?.value ? rtdbResult.value : null
  const best = anyServer && anyFs && anyRtdb
    ? [serverResult!, fsResult!, rtdbResult!].sort((a, b) => b.ts - a.ts)[0].value
    : (anyServer || anyFs || anyRtdb || '')
  cachedToken = best
  const payload = decodeJwtPayload(cachedToken!)
  if (payload && payload.exp) {
    const expMs = Number(payload.exp) * 1000
    tokenIsExpired = Date.now() > expMs
    tokenExpiryTime = expMs - 60000
  } else {
    tokenExpiryTime = Date.now() + 300000
    tokenIsExpired = true
  }
  if (onTokenRefreshed) onTokenRefreshed(cachedToken!)
  return cachedToken!
}

export async function getCdnToken(): Promise<string> {
  if (cachedToken && Date.now() < tokenExpiryTime && !tokenIsExpired) return cachedToken
  return refreshToken()
}

export function isTokenExpired(): boolean {
  return tokenIsExpired
}

export function setManualToken(token: string): boolean {
  if (!token || token.trim().length < 10) return false
  const payload = decodeJwtPayload(token.trim())
  if (!payload) return false
  cachedToken = token.trim()
  tokenIsExpired = !isTokenValid(cachedToken)
  if (payload.exp) {
    const expMs = Number(payload.exp) * 1000
    tokenExpiryTime = expMs - 60000
  } else {
    tokenExpiryTime = Date.now() + 300000
  }
  if (onTokenRefreshed) onTokenRefreshed(cachedToken)
  return true
}

export function getTokenInfo(): { token: string | null; expired: boolean; expiresAt: Date | null; ip: string } {
  const payload = cachedToken ? decodeJwtPayload(cachedToken) : null
  return {
    token: cachedToken,
    expired: tokenIsExpired,
    expiresAt: payload?.exp ? new Date(Number(payload.exp) * 1000) : null,
    ip: payload?.sip || payload?.url || ''
  }
}

export function onTokenUpdate(cb: (token: string) => void): void {
  onTokenRefreshed = cb
}

export function startTokenRefresh(): () => void {
   refreshToken()
  if (refreshTimer) clearInterval(refreshTimer)
  refreshTimer = setInterval(() => {
    refreshToken().catch(() => {})
  }, 60000)
  return () => { if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null } }
}

const CDN_TOKEN_DOMAINS = [
  'azamtvltd.co.tz',
  'zapitv.com',
  'edgenextcdn.net',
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

const EMBEDDED: Channel[] = [
  // === SPORT - DRM (Azam TV) ===
  { id: "azam1", name: "Azam Sport 1", category: "Sport", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamSport1/DASH/AzamSport1.mpd", iconUrl: "https://i.ibb.co/gbRbyf8Y/71823.jpg", drmKid: "c31df1600afc33799ecac543331803f2", drmKey: "dd2101530e222f545997d4c553787f85", isActive: true, requiresPayment: true, order: 1, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "azam2", name: "Azam Sport 2", category: "Sport", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamSport2/DASH/AzamSport2.mpd", iconUrl: "https://i.ibb.co/4ZZJsT0L/71824.jpg", drmKid: "739e7499125b31cc9948da8057b84cf9", drmKey: "1b7d44d798c351acc02f33ddfbb7682a", isActive: true, requiresPayment: true, order: 2, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "azam3", name: "Azam Sport 3", category: "Sport", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamSport3/DASH/AzamSport3.mpd", iconUrl: "https://i.ibb.co/1fxMrwr0/71825.jpg", drmKid: "2f12d7b889de381a9fb5326ca3aa166d", drmKey: "51c2d733a54306fdf89acd4c9d4f6005", isActive: true, requiresPayment: true, order: 3, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "azam4", name: "Azam Sport 4", category: "Sport", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamSport4/DASH/AzamSport4.mpd", iconUrl: "https://i.ibb.co/rKM63CtK/71861.jpg", drmKid: "1606cddebd3c36308ec5072350fb790a", drmKey: "04ece212a9201531afdd91c6f468e0b3", isActive: true, requiresPayment: true, order: 4, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },

  // === SPORT - DRM (Independent CDNs - no cdntoken needed) ===
  { id: "bein1", name: "beIN Sports 1", category: "Sport", linkType: "DRM", streamUrl: "https://unifi-live2.secureswiftcontent.com/Content/DASH/Live/channel(Bein1)/master.mpd", iconUrl: "https://files.catbox.moe/sr0aou.png", drmKid: "d48b6088253c443eb94d27cb7828f707", drmKey: "e9776141f9e949273a072b0e035070ab", isActive: true, requiresPayment: true, order: 13, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "bein2", name: "beIN Sports 2", category: "Sport", linkType: "DRM", streamUrl: "https://unifi-live2.secureswiftcontent.com/Content/DASH/Live/channel(Bein2)/master.mpd", iconUrl: "https://i.ibb.co/FLmpkkd0/71851.jpg", drmKid: "efa6ff1acefa43048e8b7adc21d98871", drmKey: "5d0f448b52a92035e3763c4a60275933", isActive: true, requiresPayment: true, order: 14, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "tnt1", name: "TNT Sport 1", category: "Sport", linkType: "DRM", streamUrl: "https://a121aivottepl-a.akamaihd.net/gru-nitro/live/clients/dash/enc/jo3rmhhp2r/out/v1/50656942ce4e40a1be824c9d83578fe9/cenc.mpd", iconUrl: "https://files.catbox.moe/8j5e02.png", drmKid: "34475edab991ad5e92548aebd710410a", drmKey: "501b209cccd323ac00bf5ac15b406cb4", isActive: true, requiresPayment: true, order: 15, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "tnt2", name: "TNT Sport 2", category: "Sport", linkType: "DRM", streamUrl: "https://a121aivottepl-a.akamaihd.net/gru-nitro/live/clients/dash/enc/jo3rmhhp2r/out/v1/50656942ce4e40a1be824c9d83578fe9/cenc.mpd", iconUrl: "https://files.catbox.moe/8j5e02.png", drmKid: "34475edab991ad5e92548aebd710410a", drmKey: "501b209cccd323ac00bf5ac15b406cb4", isActive: true, requiresPayment: true, order: 16, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "tnt3", name: "TNT Sport 3", category: "Sport", linkType: "DRM", streamUrl: "https://live-pv-ta.amazon.fastly-edge.com/lhr-nitro/live/clients/dash/enc/5sxuux529k/out/v1/bb548a3626cd4708afbb94a58d71dce9/cenc.mpd", iconUrl: "https://files.catbox.moe/8j5e02.png", drmKid: "1d96ab366bbe6451edf7407b58e2fa16", drmKey: "0116201f4a63ac5bf5787d2c610c41a7", isActive: true, requiresPayment: true, order: 17, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "tnt4", name: "TNT Sport 4", category: "Sport", linkType: "DRM", streamUrl: "https://live-pv-ta.amazon.fastly-edge.com/lhr-nitro/live/clients/dash/enc/pnu10tp36z/out/v1/912e9db56d75403b8a9ac0a719110f36/cenc.mpd", iconUrl: "https://files.catbox.moe/8j5e02.png", drmKid: "192b1115da041585c77200128549efa1", drmKey: "634e10efe4abbb14be400a3ccbac0258", isActive: true, requiresPayment: true, order: 18, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },

  // === SPORT - HLS ===
  { id: "wwe", name: "WWE", category: "Sport", linkType: "HLS", streamUrl: "https://dpv6ceilvhyrw.cloudfront.net/v1/master/3722c60a815c199d9c0ef36c5b73da68a62b09d1/cc-7ufe851j0vqbg/playlist.m3u8", iconUrl: "https://i.ibb.co/bgYXXKPH/71844.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 11, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "espn2", name: "ESPN 2", category: "Sport", linkType: "HLS", streamUrl: "http://1tv41.icu:8080/live/40405596/40405596/99623.m3u8", iconUrl: "https://files.catbox.moe/gnqxql.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 12, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "foxsports", name: "FOX Sports 1", category: "Sport", linkType: "DRM", streamUrl: "https://otte.cache.aiv-cdn.net/bom-nitro/live/clients/dash/enc/fsu3wl2rwb/out/v1/be61206c04e643349d53fb22301f3b50/cenc.mpd", iconUrl: "https://files.catbox.moe/8j5e02.png", drmKid: "5466ebd70704bdeb657f0abf3c5ca4ef", drmKey: "bdd79b72d8e48ed483aa623cc38a8a16", isActive: true, requiresPayment: true, order: 19, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },

  // === MOVIE - DRM (Azam TV) ===
  { id: "azamone", name: "Azam One", category: "Movie", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamOne/DASH/AzamOne.mpd", iconUrl: "https://i.ibb.co/wtNV1sK/71862.jpg", drmKid: "b5cbe1bb5acf3c7f9995be428245cfcd", drmKey: "89f1188a11e5e000d4443eb27ca378e1", isActive: true, requiresPayment: true, order: 20, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "azamtwo", name: "Azam Two", category: "Movie", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamTwo/DASH/AzamTwo.mpd", iconUrl: "https://i.ibb.co/rG9CrbB1/71827.jpg", drmKid: "3b92b644635f3bad9f7d09ded676ec47", drmKey: "d012a9d5834f69be1313d4864d150a5f", isActive: true, requiresPayment: true, order: 21, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "sinemazetu", name: "Sinema Zetu", category: "Movie", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/SinemaZetu/DASH/SinemaZetu.mpd", iconUrl: "https://i.ibb.co/wtNV1sK/71862.jpg", drmKid: "d628ae37a8f0336b970f250d9699461e", drmKey: "1194c3d60bb494aabe9114ca46c2738e", isActive: true, requiresPayment: true, order: 22, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "kix", name: "KIX Movies", category: "Movie", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/KIXMovies/DASH/KIXMovies.mpd", iconUrl: "https://i.ibb.co/wtNV1sK/71862.jpg", drmKid: "a7e155b282f33335ae8d553f169f443c", drmKey: "c3fdcfd5d509f1ed8550d76a525e34e5", isActive: true, requiresPayment: true, order: 23, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },

  // === MOVIE - DRM (Independent CDN) ===
  { id: "hbo", name: "HBO", category: "Movie", linkType: "DRM", streamUrl: "https://live.vrtcdn.be/groupd/live/0761024f-37fe-4254-bc37-e95d7c62b2d1/live.isml/.mpd", iconUrl: "https://i.ibb.co/wtNV1sK/71862.jpg", drmKid: "893bc63340876605f52886a42e0ccce5", drmKey: "d6c46d2d691056fbd091bf1f01b21a91", isActive: true, requiresPayment: true, order: 24, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },



  // === MUSIC ===
  { id: "cheka", name: "Cheka Plus TV", category: "Music", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/ChekaPlusTV/DASH/ChekaPlusTV.mpd", iconUrl: "https://i.ibb.co/mVbY24Mt/71836.jpg", drmKid: "4dce7643f03c3327832b657d74056b6b", drmKey: "8b8675b9d2ff24dd7c7619d86a698231", isActive: true, requiresPayment: true, order: 30, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "zamaradi", name: "Zamaradi TV", category: "Music", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/ZamaradiTV/DASH/ZamaradiTV.mpd", iconUrl: "https://i.ibb.co/mVbY24Mt/71836.jpg", drmKid: "f956e7bf1000356fa2e8d472ab16f605", drmKey: "e1251dfc8cdf06f5a2fc2e05ee693120", isActive: true, requiresPayment: true, order: 31, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "wasafi", name: "Wasafi TV", category: "Music", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/WasafiTV/DASH/WasafiTV.mpd", iconUrl: "https://i.ibb.co/mVbY24Mt/71836.jpg", drmKid: "8714fe102679348e9c76cfd315dacaa0", drmKey: "a8b86ceda831061c13c7c4c67bd77f8e", isActive: true, requiresPayment: true, order: 32, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "crown", name: "Crown TV", category: "Music", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/CrownTv/DASH/CrownTv.mpd", iconUrl: "https://i.ibb.co/mVbY24Mt/71836.jpg", drmKid: "e3eb6e0656ec3c22aa308aaa3f82c565", drmKey: "a7634d6defd2c255135095c45bc442fb", isActive: true, requiresPayment: true, order: 33, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "traceurban", name: "Trace Urban", category: "Music", linkType: "HLS", streamUrl: "https://lightning-traceurban-samsungau.amagi.tv/playlist720p.m3u8", iconUrl: "https://i.ibb.co/mVbY24Mt/71836.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 34, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },

  // === NEWS ===
  { id: "utv", name: "UTV", category: "News", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/UTV/DASH/UTV.mpd", iconUrl: "https://files.catbox.moe/qwe7tx.jpg", drmKid: "31b8fc6289fe3ca698588a59d845160c", drmKey: "f8c4e73f419cb80db3bdf4a974e31894", isActive: true, requiresPayment: true, order: 40, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },


  // === KIDS ===
  { id: "babytv", name: "Baby TV", category: "Kids", linkType: "DRM", streamUrl: "https://cache07.zapitv.com/live/eds_c2/BABYTV/dash_live_ez/BABYTV.mpd", iconUrl: "https://i.ibb.co/hFmnHL2F/71988.jpg", drmKid: "7556319f3ce54d51b955fa0887ee7388", drmKey: "d36a3893e796b5934d17fd866f133a82", isActive: true, requiresPayment: true, order: 50, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "cartoon", name: "Cartoon Network", category: "Kids", linkType: "HLS", streamUrl: "https://cdn4.skygo.mn/live/disk1/Cartoon_Network/HLSv3-FTA/Cartoon_Network.m3u8", iconUrl: "https://i.ibb.co/HphLxnZg/71985.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 51, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "cbeebies", name: "CBEEBIES", category: "Kids", linkType: "HLS", streamUrl: "https://cdn4.skygo.mn/live/disk1/Cbeebies/HLSv3-FTA/Cbeebies.m3u8", iconUrl: "https://i.ibb.co/hFmnHL2F/71988.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 52, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },

  // === RELIGION ===
  { id: "zbc", name: "ZBC", category: "Religion", linkType: "DRM", streamUrl: "https://cdnedgch2.azamtvltd.co.tz/live/eds/ZBC/DASH/ZBC.mpd", iconUrl: "https://i.ibb.co/mVbY24Mt/71836.jpg", drmKid: "e91fec140bc5316f919b4dc9c16287d7", drmKey: "79884fad0dbfcdc43d3e33c82a1f1cfa", isActive: true, requiresPayment: true, order: 60, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },

  // === GENERAL ===
  { id: "oha", name: "OHA TV", category: "General", linkType: "HLS", streamUrl: "https://www.oha.to/play/3064015582/index.m3u8", iconUrl: "https://i.ibb.co/mVbY24Mt/71836.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 80, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "natgeo", name: "Nat Geo", category: "General", linkType: "HLS", streamUrl: "http://mag.trexlive.me/play/live.php?mac=00:1a:79:be:27:e4&stream=1916215&extension=ts&play_token=Pv360myEgu", iconUrl: "https://i.ibb.co/cSJSz9cC/71982.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 81, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "sonypix", name: "Sony Pix", category: "General", linkType: "HLS", streamUrl: "http://ffg.gogo8k.me/play/live.php?mac=00:1A:79:CC:C6:DC&stream=441205&extension=ts&play_token=IdSmSRA2Rw", iconUrl: "https://files.catbox.moe/i2dcrs.png", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 83, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
]

let apiChannelCache: Channel[] | null = null
let apiChannelCacheTime = 0

export async function getChannels(): Promise<Channel[]> {
  const now = Date.now()
  const source = getChannelSource()

  // CDN token mode: use the embedded channels and their CDN tokens directly.
  if (source === 'cdn') return EMBEDDED

  // API mode is the primary source. If it fails, fall back to CDN-token channels.
  if (apiChannelCache && now - apiChannelCacheTime < 60000) return apiChannelCache

  try {
    const catalog = await fetchClverChannels()
    if (catalog.ok && catalog.channels.length > 0) {
      apiChannelCache = catalog.channels.map((channel, index) => ({
        ...clverToChannel(channel, index + 1),
        id: `clver_${channel.id}`,
        createdAt: now,
      }))
      apiChannelCacheTime = now
      return apiChannelCache
    }
  } catch {
    // API unavailable — fall back to the embedded list
  }

  return EMBEDDED
}

export async function addChannel(channel: Omit<Channel, 'id' | 'createdAt'>): Promise<Channel> {
  const ch = { ...channel, id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, createdAt: Date.now() }
  EMBEDDED.push(ch as Channel)
  if (apiChannelCache) {
    apiChannelCache = [ch as Channel, ...apiChannelCache]
    apiChannelCacheTime = Date.now()
  }
  return ch as Channel
}

export async function updateChannel(id: string, channel: Partial<Channel>): Promise<Channel> {
  const idx = EMBEDDED.findIndex((c) => c.id === id)
  if (idx !== -1) {
    EMBEDDED[idx] = { ...EMBEDDED[idx], ...channel }
    if (apiChannelCache) {
      const cacheIdx = apiChannelCache.findIndex((c) => c.id === id)
      if (cacheIdx !== -1) apiChannelCache[cacheIdx] = { ...apiChannelCache[cacheIdx], ...channel, id }
    }
    return EMBEDDED[idx]
  }

  if (apiChannelCache) {
    const cacheIdx = apiChannelCache.findIndex((c) => c.id === id)
    if (cacheIdx !== -1) {
      apiChannelCache[cacheIdx] = { ...apiChannelCache[cacheIdx], ...channel, id }
      apiChannelCacheTime = Date.now()
      return apiChannelCache[cacheIdx]
    }
  }

  throw new Error('Not found')
}

export async function deleteChannel(id: string): Promise<void> {
  const idx = EMBEDDED.findIndex((c) => c.id === id)
  if (idx !== -1) EMBEDDED.splice(idx, 1)
  if (apiChannelCache) {
    apiChannelCache = apiChannelCache.filter((c) => c.id !== id)
  }
}