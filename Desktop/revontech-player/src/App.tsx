import { useState, useEffect } from 'react'
import ChannelGrid from './components/ChannelGrid'
import VideoPlayer from './components/VideoPlayer'
import AdminPanel from './components/AdminPanel'
import type { Channel } from './lib/types'
import { getChannels } from './lib/api'

export default function App() {
  const [channels, setChannels] = useState<Channel[]>([])
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null)
  const [showAdmin, setShowAdmin] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const path = window.location.pathname
    if (path === '/admin') {
      setShowAdmin(true)
      setLoading(false)
      return
    }
    loadChannels()
  }, [])

  async function loadChannels() {
    setLoading(true)
    try {
      const chs = await getChannels()
      setChannels(chs)
    } catch {
      console.error('Failed to load channels')
    }
    setLoading(false)
  }

  if (showAdmin) return <AdminPanel />

  if (activeChannel) {
    return (
      <VideoPlayer
        channel={activeChannel}
        onBack={() => setActiveChannel(null)}
      />
    )
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-3 border-red-500/30 border-t-red-500 rounded-full animate-spin" />
          <p className="text-gray-400 text-sm">Loading channels...</p>
        </div>
      </div>
    )
  }

  return <ChannelGrid channels={channels} onPlay={setActiveChannel} />
}
