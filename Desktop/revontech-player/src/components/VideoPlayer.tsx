import { useEffect, useRef, useState, useCallback } from 'react'
import Hls from 'hls.js'
import type { Channel } from '../lib/types'
import { getCdnToken, needsCdnToken, isIpRestricted, isCorsAllowed, startTokenRefresh, isTokenExpired, onTokenUpdate } from '../lib/api'
import { isClverEndpoint, resolveClverStream } from '../lib/clver'

function toBase64Url(str: string): string {
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function proxyUrl(targetUrl: string, cdntoken: string): string {
  const b64 = toBase64Url(targetUrl)
  return cdntoken ? `/api/proxy/${b64}?cdntoken=${encodeURIComponent(cdntoken)}` : `/api/proxy/${b64}`
}

interface Props {
  channel: Channel
  onBack: () => void
}

export default function VideoPlayer({ channel, onBack }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [qualityLevels, setQualityLevels] = useState<{height: number; bitrate: number}[]>([])
  const [currentQuality, setCurrentQuality] = useState<number>(-1)
  const [retryCount, setRetryCount] = useState(0)
  const [tokenCountdown, setTokenCountdown] = useState<number>(0)
  const hlsRef = useRef<Hls | null>(null)
  const playerRef = useRef<any>(null)
  const initRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (isClverEndpoint(channel.streamUrl)) return

    const stopRefresh = startTokenRefresh()
    setTokenCountdown(60)
    const countdownInterval = setInterval(() => {
      setTokenCountdown(prev => prev <= 1 ? 60 : prev - 1)
    }, 1000)
    const handleTokenUpdate = (_newToken: string) => {
      setTokenCountdown(60)
      if (error && error.includes('Token expired')) {
        setError(null)
        setLoading(true)
        setRetryCount(prev => prev + 1)
        if (initRef.current) initRef.current()
      }
    }
    onTokenUpdate(handleTokenUpdate)
    return () => { stopRefresh(); clearInterval(countdownInterval) }
  }, [])

  const handleRefresh = useCallback(() => {
    setError(null)
    setLoading(true)
    setRetryCount(prev => prev + 1)
    if (initRef.current) initRef.current()
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const v = video
    let cancelled = false

    async function init() {
      setLoading(true)
      setError(null)
      setQualityLevels([])
      setCurrentQuality(-1)

      let streamUrl = channel.streamUrl
      let linkType: Channel['linkType'] = channel.linkType
      let drmKid = channel.drmKid
      let drmKey = channel.drmKey
      let drmScheme: string | null = null
      let drmLicenseUrl: string | null = null
      const fromApi = isClverEndpoint(channel.streamUrl)

      if (fromApi) {
        try {
          const resolved = await resolveClverStream(channel.streamUrl)
          const stream = resolved.stream!
          streamUrl = stream.playback_url
          linkType = stream.type === 'hls' || streamUrl.includes('.m3u8') ? 'HLS' : 'DASH'
          drmScheme = stream.drm_scheme ?? null
          drmLicenseUrl = stream.drm_license_url ?? null
          if (stream.clearkey) {
            drmKid = stream.clearkey.kid
            drmKey = stream.clearkey.key
          }
        } catch (e) {
          if (!cancelled) {
            setError(`API stream error: ${e instanceof Error ? e.message : String(e)}`)
            setLoading(false)
          }
          return
        }
      }

      if (cancelled) return

      const isDash = linkType === 'DASH' || linkType === 'DRM' || streamUrl.endsWith('.mpd')
      const isHls = !isDash
      const ipRestricted = isIpRestricted(streamUrl)
      const corsAllowed = isCorsAllowed(streamUrl)

      if (isHls) {
        const cdntoken = needsCdnToken(streamUrl) ? await getCdnToken() : ''
        let playUrl: string

        if (fromApi) {
          playUrl = streamUrl
        } else if (corsAllowed && cdntoken) {
          playUrl = streamUrl + (streamUrl.includes('?') ? '&' : '?') + 'cdntoken=' + cdntoken
        } else if (ipRestricted && cdntoken) {
          playUrl = streamUrl + (streamUrl.includes('?') ? '&' : '?') + 'cdntoken=' + cdntoken
        } else {
          playUrl = proxyUrl(streamUrl, cdntoken)
        }

        const nativeHlsSupported = v.canPlayType('application/vnd.apple.mpegurl') !== ''
        if (channel.nativeHls && nativeHlsSupported) {
          v.src = playUrl
          v.addEventListener('loadedmetadata', () => {
            if (!cancelled) { setLoading(false); v.play().catch(() => {}) }
          }, { once: true })
          return
        }

        if (Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
            backBufferLength: 90,
            maxBufferLength: 60,
            maxMaxBufferLength: 120,
            maxBufferSize: 120 * 1024 * 1024,
            maxBufferHole: 0.5,
            maxStarvationDelay: 4,
            maxLoadingDelay: 4,
            startLevel: -1,
            startFragPrefetch: true,
            progressive: true,
            abrEwmaDefaultEstimate: 500000,
            abrEwmaSlowVoD: 3000,
            abrEwmaFastVoD: 500,
            abrEwmaSlowLive: 3000,
            abrEwmaFastLive: 500,
            liveSyncDurationCount: 4,
            liveMaxLatencyDurationCount: 12,
            fragLoadingMaxRetry: 10,
            fragLoadingRetryDelay: 500,
            fragLoadingMaxRetryTimeout: 15000,
            manifestLoadingMaxRetry: 6,
            manifestLoadingRetryDelay: 500,
            levelLoadingMaxRetry: 6,
            xhrSetup: (xhr: XMLHttpRequest) => {
              if (ipRestricted) {
                xhr.withCredentials = false
              }
            },
          })
          hlsRef.current = hls
          hls.loadSource(playUrl)
          hls.attachMedia(v)

          hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
            if (cancelled) return
            const levels = data.levels.map((l: any) => ({
              height: l.height,
              bitrate: l.bitrate,
            }))
            setQualityLevels(levels)
            setLoading(false)
            v.play().catch(() => {})
          })

          hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => {
            setCurrentQuality(data.level)
          })

          let networkRetries = 0
          hls.on(Hls.Events.ERROR, (_ev: any, data: any) => {
            if (cancelled) return
            if (data.fatal) {
              const status = data.response?.code
              if (status === 403 || status === 401) {
                setError('This stream provider blocks server playback. Use an HTTPS m3u8 link or the API channel for this channel.')
                setLoading(false)
                return
              }
              if (data.details === 'bufferAddCodecError' || data.details === 'bufferIncompatibleCodecsError') {
                if (v.canPlayType('application/vnd.apple.mpegurl')) {
                  hls.destroy()
                  hlsRef.current = null
                  v.src = playUrl
                  v.addEventListener('loadedmetadata', () => {
                    if (!cancelled) { setLoading(false); v.play().catch(() => {}) }
                  }, { once: true })
                  return
                }
                setError('This channel is HEVC/H.265, which this browser cannot play. Use Safari or add an H.264 m3u8 link.')
                setLoading(false)
                return
              }
              if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 3) {
                networkRetries++
                setTimeout(() => { if (!cancelled) hls.startLoad() }, 2000 * networkRetries)
              } else {
                setError(`HLS error: ${data.type} - ${data.details || ''}`)
                setLoading(false)
              }
            }
          })
        } else if (v.canPlayType('application/vnd.apple.mpegurl')) {
          v.src = playUrl
          v.addEventListener('loadedmetadata', () => {
            if (!cancelled) { setLoading(false); v.play().catch(() => {}) }
          }, { once: true })
        } else {
          setError('HLS not supported')
          setLoading(false)
        }
      } else if (isDash) {
        try {
          const shakaMod: any = await import('shaka-player/dist/shaka-player.compiled.js')
          if (cancelled) return
          const shaka = shakaMod.default || shakaMod
          shaka.polyfill.installAll()
          if (!shaka.Player.isBrowserSupported()) {
            setError('DASH/DRM not supported')
            setLoading(false)
            return
          }

          const player = new shaka.Player()
          playerRef.current = player
          await player.attach(v)

          const cdntoken = needsCdnToken(streamUrl) ? await getCdnToken() : ''

          if ((drmScheme === 'widevine' || linkType === 'DRM') && drmLicenseUrl) {
            player.configure({
              drm: {
                servers: {
                  'com.widevine.alpha': drmLicenseUrl,
                },
                preferredKeySystems: ['com.widevine.alpha'],
              },
            })
          } else if (drmKid && drmKey) {
            player.configure({
              drm: {
                clearKeys: {
                  [drmKid]: drmKey,
                },
                preferredKeySystems: ['org.w3.clearkey'],
              },
            })
          }

          player.configure({
            streaming: {
              retryParameters: {
                maxAttempts: 5,
                baseDelay: 1000,
                backoffFactor: 2,
                fuzzFactor: 0.5,
                timeout: 30000,
              },
              bufferingGoal: 30,
              rebufferingGoal: 2,
              bufferBehind: 60,
              ignoreTextStreamFailures: true,
              stallEnabled: true,
              stallThreshold: 1,
            },
            abr: {
              enabled: true,
              defaultBandwidthEstimate: 800000,
            },
          })

          let mpdUrl: string

          if (fromApi) {
            // API playback URLs are already signed and IP-bound; load directly.
            mpdUrl = streamUrl
          } else if (corsAllowed && cdntoken) {
            // Azam/zapitv CDN has CORS Allow-Origin: * - let Shaka fetch MPD directly from CDN,
            // then use a RESPONSE filter to strip DRM and inject ClearKey signaling in-flight.
            // NO blob URL — segments resolve relative to the original CDN URL, avoiding
            // blob: ERR_FILE_NOT_FOUND and "URL scheme blob not supported" errors.
            mpdUrl = streamUrl + (streamUrl.includes('?') ? '&' : '?') + 'cdntoken=' + cdntoken

            // Request filter: append cdntoken to all segment/key requests to CDN domains
            player.getNetworkingEngine().registerRequestFilter((_type: any, request: any) => {
              if (request.uris) {
                request.uris = request.uris.map((uri: string) => {
                  if ((uri.includes('azamtvltd.co.tz') || uri.includes('zapitv.com') || uri.includes('edgenextcdn.net')) && !uri.includes('cdntoken=')) {
                    return uri + (uri.includes('?') ? '&' : '?') + 'cdntoken=' + cdntoken
                  }
                  return uri
                })
              }
            })

            // Response filter: intercept the MPD response and modify it BEFORE Shaka parses it.
            // This replaces the blob URL approach entirely — no blob: URLs are created.
            player.getNetworkingEngine().registerResponseFilter((_type: any, response: any, request: any) => {
              const uri = (request.uris && request.uris[0]) || ''
              const ct = (response.headers && (response.headers['content-type'] || response.headers['Content-Type'])) || ''
              const isManifest = uri.includes('.mpd') || ct.includes('dash') || ct.includes('xml')

              if (isManifest && response.data) {
                try {
                  const text = new TextDecoder().decode(response.data)
                  if (!text.includes('<MPD') && !text.includes('<?xml')) return

                  let mpdText = text

                  // Extract KID per AdaptationSet BEFORE stripping ContentProtection
                  const sets = mpdText.match(/<AdaptationSet[^>]*>[\s\S]*?<\/AdaptationSet>/g) || []
                  const hasKid: boolean[] = []
                  const kids: string[] = []
                  for (const block of sets) {
                    const kidMatch = block.match(/default_KID="([a-f0-9-]+)"/i)
                    hasKid.push(!!kidMatch)
                    kids.push(kidMatch ? kidMatch[1] : '')
                  }

                  // Strip all ContentProtection elements (Widevine, PlayReady, Nagra, mp4protection)
                  mpdText = mpdText.replace(/<ContentProtection[^>]*>[\s\S]*?<\/ContentProtection>/g, '')
                  mpdText = mpdText.replace(/<ContentProtection[^>]*\/>/g, '')
                  mpdText = mpdText.replace(/<cenc:pssh[^>]*>[\s\S]*?<\/cenc:pssh>/g, '')

                  // Re-add ClearKey ContentProtection after each AdaptationSet opening tag that had a KID
                  let setIdx = 0
                  mpdText = mpdText.replace(/<AdaptationSet[^>]*>/g, (match) => {
                    const idx = setIdx++
                    if (idx < hasKid.length && hasKid[idx]) {
                      const kid = kids[idx]
                      return match + `<ContentProtection schemeIdUri="urn:mpeg:dash:mp4protection:2011" value="cenc" cenc:default_KID="${kid}"/><ContentProtection schemeIdUri="urn:uuid:1077efec-c0b2-4d02-ace3-3c1e52e2fb4b" value="org.w3.clearkey"/>`
                    }
                    return match
                  })

                  // Fallback: if no KID was found in any AdaptationSet, use channel's drmKid
                  if (!hasKid.some(h => h) && drmKid) {
                    const kidUuid = drmKid.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')
                    mpdText = mpdText.replace(/<AdaptationSet[^>]*>/, (match) =>
                      match + `<ContentProtection schemeIdUri="urn:mpeg:dash:mp4protection:2011" value="cenc" cenc:default_KID="${kidUuid}"/><ContentProtection schemeIdUri="urn:uuid:1077efec-c0b2-4d02-ace3-3c1e52e2fb4b" value="org.w3.clearkey"/>`
                    )
                  }

                  response.data = new TextEncoder().encode(mpdText)
                } catch (_e) {
                  // If modification fails, let original MPD pass through
                }
              }
            })
          } else {
            // Other CDNs: route through proxy (which strips DRM and adds ClearKey signaling)
            mpdUrl = proxyUrl(streamUrl, cdntoken)
          }

          await player.load(mpdUrl)

          const tracks = player.getVariantTracks()
          if (tracks && tracks.length > 0) {
            setQualityLevels(tracks.map((t: any) => ({
              height: t.height || 0,
              bitrate: t.bandwidth || 0,
            })).sort((a: any, b: any) => b.height - a.height))
          }

          player.addEventListener('error', (event: any) => {
            if (cancelled) return
            const detail = event?.detail
            console.error('[Shaka Error]', detail?.category, detail?.code, detail?.message)
          })

          if (!cancelled) { setLoading(false); v.play().catch(() => {}) }
        } catch (e: any) {
          if (!cancelled) {
            const msg = e?.message || String(e)
            if (ipRestricted && (msg.includes('403') || msg.includes('MPD fetch failed'))) {
              const expired = isTokenExpired()
              setError(expired
                ? 'Token expired. Auto-refreshing every 60s - press Retry.'
                : `Stream error: ${msg}`)
            } else {
              setError(`DRM error: ${msg}`)
            }
            setLoading(false)
          }
        }
      } else {
        const directUrl = proxyUrl(channel.streamUrl, '')
        v.src = directUrl
        v.addEventListener('loadedmetadata', () => {
          if (!cancelled) { setLoading(false); v.play().catch(() => {}) }
        }, { once: true })
      }
    }

    initRef.current = init
    init()

    return () => {
      cancelled = true
      if (hlsRef.current) {
        hlsRef.current.destroy()
        hlsRef.current = null
      }
      if (playerRef.current) {
        playerRef.current.destroy()
        playerRef.current = null
      }
    }
  }, [channel, retryCount])

  const setHlsQuality = (levelIndex: number) => {
    const hls = hlsRef.current
    if (!hls) return
    if (levelIndex === -1) {
      hls.currentLevel = -1
    } else {
      hls.currentLevel = levelIndex
    }
    setCurrentQuality(levelIndex)
  }

  const setDashQuality = (trackIndex: number) => {
    const player = playerRef.current
    if (!player) return
    const tracks = player.getVariantTracks()
    if (trackIndex === -1) {
      player.configure({ abr: { enabled: true } })
    } else if (trackIndex < tracks.length) {
      player.configure({ abr: { enabled: false } })
      player.selectVariantTrack(tracks[trackIndex], true)
    }
    setCurrentQuality(trackIndex)
  }

  const isDash = channel.linkType === 'DASH' || channel.linkType === 'DRM' || channel.streamUrl.endsWith('.mpd')

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 bg-black/80">
        <button onClick={onBack} className="text-white hover:text-gray-300 flex items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          <span className="text-sm font-semibold">Back</span>
        </button>
        <div className="text-white text-sm font-bold truncate max-w-[40%]">{channel.name}</div>
        <div className="flex items-center gap-2">
          {qualityLevels.length > 1 && (
            <div className="relative group">
              <button className="text-white hover:text-gray-300 flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 transition-colors">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
                <span className="text-xs font-medium">
                  {currentQuality === -1 ? 'Auto' : qualityLevels[currentQuality]?.height ? `${qualityLevels[currentQuality].height}p` : 'Auto'}
                </span>
              </button>
              <div className="absolute right-0 top-full mt-1 bg-gray-900 border border-gray-700 rounded-lg shadow-xl z-50 hidden group-hover:block min-w-[100px]">
                <button
                  onClick={() => isDash ? setDashQuality(-1) : setHlsQuality(-1)}
                  className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-800 rounded-t-lg ${currentQuality === -1 ? 'text-red-400 font-bold' : 'text-white'}`}
                >
                  Auto
                </button>
                {qualityLevels.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => isDash ? setDashQuality(i) : setHlsQuality(i)}
                    className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-800 last:rounded-b-lg ${currentQuality === i ? 'text-red-400 font-bold' : 'text-white'}`}
                  >
                    {q.height ? `${q.height}p` : `${Math.round(q.bitrate / 1000)}kbps`}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button onClick={handleRefresh} className="text-white hover:text-gray-300 flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 transition-colors" title="Refresh stream">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
            <span className="text-xs font-medium">Refresh</span>
          </button>
        </div>
      </div>

      <div className="flex-1 relative flex items-center justify-center">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60 z-10">
            <div className="flex flex-col items-center gap-3">
              <div className="w-10 h-10 border-3 border-white/30 border-t-white rounded-full animate-spin" />
              <span className="text-white text-sm">Loading stream...</span>
            </div>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-10">
            <div className="text-center px-6">
              <div className="text-red-400 text-lg font-bold mb-2">Playback Error</div>
              <div className="text-gray-400 text-sm mb-4">{error}</div>
              {error.includes('Token expired') && (
                <div className="text-yellow-400 text-xs mb-4 flex items-center justify-center gap-2">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  <span>Auto-refreshing token in {tokenCountdown}s...</span>
                </div>
              )}
              <div className="flex gap-3 justify-center">
                <button onClick={handleRefresh} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-semibold flex items-center gap-2">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
                  Retry
                </button>
                <button onClick={onBack} className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-sm">
                  Go Back
                </button>
              </div>
            </div>
          </div>
        )}

        <video
          ref={videoRef}
          className="w-full h-full object-contain"
          controls
          autoPlay
          playsInline
        />
      </div>
    </div>
  )
}