import { useState, useEffect } from 'react'
import ChannelGrid from './components/ChannelGrid'
import VideoPlayer from './components/VideoPlayer'
import AdminPanel from './components/AdminPanel'
import SubscriptionModal from './components/SubscriptionModal'
import type { Channel } from './lib/types'
import { getChannels } from './lib/api'
import { isSubscribed, getSubscription, subscriptionDaysLeft } from './lib/subscription'
import { isLoggedIn, login, createSession, logout } from './lib/auth'

export default function App() {
  const [channels, setChannels] = useState<Channel[]>([])
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null)
  const [showAdmin, setShowAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [authed, setAuthed] = useState(isLoggedIn())
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [loginError, setLoginError] = useState('')
  const [subscribed, setSubscribed] = useState(isSubscribed())
  const [showSubscribe, setShowSubscribe] = useState(false)
  const [pendingChannel, setPendingChannel] = useState<Channel | null>(null)
  const subscription = subscribed ? getSubscription() : null

  useEffect(() => {
    if (window.location.pathname === '/admin') {
      setShowAdmin(true)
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

  function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    if (login(user, pass)) {
      createSession()
      setAuthed(true)
      setLoginError('')
    } else {
      setLoginError('Invalid username or password')
    }
  }

  function handlePlay(channel: Channel) {
    if (channel.requiresPayment && !isSubscribed()) {
      setPendingChannel(channel)
      setShowSubscribe(true)
      return
    }
    setActiveChannel(channel)
  }

  function handleCloseSubscribe() {
    setShowSubscribe(false)
    const channel = pendingChannel
    setPendingChannel(null)
    if (channel && isSubscribed()) {
      setActiveChannel(channel)
    }
  }

  if (showAdmin && !authed) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="w-full max-w-sm mx-4">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-black text-white mb-1">
              <span className="text-red-500">KI</span>TONGA TV
            </h1>
            <p className="text-gray-500 text-sm">Admin Panel</p>
          </div>
          <form onSubmit={handleLogin} className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Username</label>
              <input type="text" value={user} onChange={(e) => setUser(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-red-500/50"
                placeholder="Enter username" autoComplete="username" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Password</label>
              <input type="password" value={pass} onChange={(e) => setPass(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-red-500/50"
                placeholder="Enter password" autoComplete="current-password" />
            </div>
            {loginError && (
              <p className="text-red-400 text-sm text-center">{loginError}</p>
            )}
            <button type="submit"
              className="w-full bg-red-600 hover:bg-red-700 text-white rounded-lg py-2.5 text-sm font-bold transition-colors">
              Login
            </button>
          </form>
          <div className="text-center mt-4">
            <a href="/" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">
              Back to Home
            </a>
          </div>
        </div>
      </div>
    )
  }

  if (showAdmin && authed) {
    return <AdminPanel onLogout={() => { logout(); setAuthed(false) }} />
  }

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

  return (
    <>
      <ChannelGrid channels={channels} onPlay={handlePlay} />
      <button
        onClick={() => { setPendingChannel(null); setShowSubscribe(true) }}
        className="fixed bottom-5 right-5 z-40 rounded-full border border-red-500/40 bg-gray-950/90 px-4 py-2.5 text-xs font-bold text-white shadow-xl backdrop-blur transition-colors hover:bg-red-600"
      >
        {subscription ? `Premium · ${subscriptionDaysLeft(subscription)}d left` : 'Subscribe'}
      </button>
      <SubscriptionModal
        open={showSubscribe}
        onClose={handleCloseSubscribe}
        onSubscribed={() => setSubscribed(true)}
        channelName={pendingChannel?.name}
      />
    </>
  )
}