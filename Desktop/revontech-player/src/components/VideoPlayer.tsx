import { useEffect, useRef, useState } from 'react'
import Hls from 'hls.js'
import type { Channel } from '../lib/types'

interface Props {
  channel: Channel
  onBack: () => void
}

export default function VideoPlayer({ channel, onBack }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const hlsRef = useRef<Hls | null>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const v = video
    let cancelled = false

    async function init() {
      setLoading(true)
      setError(null)

      const isHls = channel.linkType === 'HLS' || channel.streamUrl.endsWith('.m3u8') || channel.streamUrl.endsWith('.m3u')
      const isDash = channel.linkType === 'DASH' || channel.linkType === 'DRM' || channel.streamUrl.endsWith('.mpd')

      const proxyUrl = `/api/proxy?url=${encodeURIComponent(channel.streamUrl)}`

      if (isHls) {
        if (Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
            backBufferLength: 90,
            maxBufferLength: 30,
            maxMaxBufferLength: 60,
          })
          hlsRef.current = hls
          hls.loadSource(proxyUrl)
          hls.attachMedia(v)
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (!cancelled) { setLoading(false); v.play().catch(() => {}) }
          })
          hls.on(Hls.Events.ERROR, (_ev: any, data: any) => {
            if (!cancelled && data.fatal) {
              setError(`Playback error: ${data.type}`)
              setLoading(false)
            }
          })
        } else if (v.canPlayType('application/vnd.apple.mpegurl')) {
          v.src = proxyUrl
          v.addEventListener('loadedmetadata', () => {
            if (!cancelled) { setLoading(false); v.play().catch(() => {}) }
          }, { once: true })
        } else {
          setError('HLS playback not supported in this browser')
          setLoading(false)
        }
      } else if (isDash) {
        try {
          const shakaMod: any = await import('shaka-player/dist/shaka-player.compiled.js')
          if (cancelled) return
          const shaka = shakaMod.default || shakaMod
          shaka.polyfill.installAll()
          if (!shaka.Player.isBrowserSupported()) {
            setError('DASH/DRM playback not supported in this browser')
            setLoading(false)
            return
          }
          const player = new shaka.Player()
          await player.attach(v)

          if (channel.drmKid && channel.drmKey) {
            player.configure({
              drm: {
                clearKeys: {
                  [channel.drmKid]: channel.drmKey,
                },
              },
            })
          }

          await player.load(proxyUrl)
          if (!cancelled) { setLoading(false); v.play().catch(() => {}) }
        } catch (e: any) {
          if (!cancelled) {
            setError(`DRM error: ${e.message || e}`)
            setLoading(false)
          }
        }
      } else {
        v.src = proxyUrl
        v.addEventListener('loadedmetadata', () => {
          if (!cancelled) { setLoading(false); v.play().catch(() => {}) }
        }, { once: true })
      }
    }

    init()

    return () => {
      cancelled = true
      if (hlsRef.current) {
        hlsRef.current.destroy()
        hlsRef.current = null
      }
    }
  }, [channel])

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 bg-black/80">
        <button onClick={onBack} className="text-white hover:text-gray-300 flex items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          <span className="text-sm font-semibold">Back</span>
        </button>
        <div className="text-white text-sm font-bold truncate max-w-[60%]">{channel.name}</div>
        <div className="w-16" />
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
              <button onClick={onBack} className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-sm">
                Go Back
              </button>
            </div>
          </div>
        )}

        <video
          ref={videoRef}
          className="w-full h-full object-contain"
          controls
          autoPlay
          playsInline
          crossOrigin="anonymous"
        />
      </div>
    </div>
  )
}
