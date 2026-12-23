import { useState, useEffect } from 'react'
import ChannelGrid from './components/ChannelGrid'
import VideoPlayer from './components/VideoPlayer'
import AdminPanel from './components/AdminPanel'
import SubscriptionModal from './components/SubscriptionModal'
import LoginScreen from './components/LoginScreen'
import type { Channel } from './lib/types'
import type { AccountState, AccountSubscription, AccountUser } from './lib/account'
import { fetchMe, logoutUser } from './lib/account'
import { getChannels } from './lib/api'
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
  const [account, setAccount] = useState<AccountUser | null>(null)
  const [subscription, setSubscription] = useState<AccountSubscription | null>(null)
  const [accountLoading, setAccountLoading] = useState(true)
  const [showSubscribe, setShowSubscribe] = useState(false)
  const [pendingChannel, setPendingChannel] = useState<Channel | null>(null)

  const subscribed = !!subscription && subscription.expiresAt > Date.now()
  const daysLeft = subscription ? Math.max(0, Math.ceil((subscription.expiresAt - Date.now()) / 86400000)) : 0

  useEffect(() => {
    let cancelled = false

    async function bootstrap() {
      if (window.location.pathname === '/admin') {
        setShowAdmin(true)
        setAccountLoading(false)
        return
      }
      const me = await fetchMe()
      if (cancelled) return
      if (me) {
        setAccount(me.user)
        setSubscription(me.subscription)
      }
      setAccountLoading(false)
      if (me) loadChannels()
    }

    bootstrap()
    return () => { cancelled = true }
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

  function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault()
    if (login(user, pass)) {
      createSession(pass)
      setAuthed(true)
      setLoginError('')
    } else {
      setLoginError('Invalid username or password')
    }
  }

  function handleUserAuth(state: AccountState) {
    setAccount(state.user)
    setSubscription(state.subscription)
    loadChannels()
  }

  async function refreshAccount() {
    const me = await fetchMe()
    if (me) {
      setAccount(me.user)
      setSubscription(me.subscription)
    }
  }

  function handleUserLogout() {
    logoutUser()
    setAccount(null)
    setSubscription(null)
    setActiveChannel(null)
    setChannels([])
  }

  function handlePlay(channel: Channel) {
    if (channel.requiresPayment && !subscribed) {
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
    const active = subscription && subscription.expiresAt > Date.now()
    if (channel && active) {
      setActiveChannel(channel)
    }
  }

  if (showAdmin && !authed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA]" style={{ fontFamily: 'Poppins, sans-serif' }}>
        <div className="w-full max-w-sm mx-4">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-extrabold text-[#0F2C4D]" style={{ fontWeight: 800 }}>
              <span className="text-[#FFD200] bg-[#1B3A5C] px-1.5 rounded-lg">KI</span>TONGA TV
            </h1>
            <p className="text-[#6B7280] text-sm font-medium mt-1">Admin Panel</p>
          </div>
          <form onSubmit={handleAdminLogin} className="bg-white border border-[#E5E7EB] rounded-3xl p-6 space-y-4 shadow-lg" style={{ boxShadow: '0 4px 24px rgba(27,58,92,.08)' }}>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280] mb-1">Username</label>
              <input type="text" value={user} onChange={(e) => setUser(e.target.value)}
                className="w-full bg-[#F5F7FA] border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm text-[#1A1A2E] focus:outline-none focus:border-[#1B3A5C] transition-colors"
                placeholder="Enter username" autoComplete="username" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280] mb-1">Password</label>
              <input type="password" value={pass} onChange={(e) => setPass(e.target.value)}
                className="w-full bg-[#F5F7FA] border border-[#E5E7EB] rounded-xl px-4 py-2.5 text-sm text-[#1A1A2E] focus:outline-none focus:border-[#1B3A5C] transition-colors"
                placeholder="Enter password" autoComplete="current-password" />
            </div>
            {loginError && (
              <p className="text-red-500 text-sm text-center font-medium">{loginError}</p>
            )}
            <button type="submit"
              className="w-full bg-[#FFD200] hover:bg-[#FFE54B] text-[#0F2C4D] rounded-xl py-2.5 text-sm font-bold transition-colors"
              style={{ boxShadow: '0 4px 16px rgba(255,210,0,.3)' }}>
              Login
            </button>
          </form>
          <div className="text-center mt-4">
            <a href="/" className="text-[#6B7280] hover:text-[#1B3A5C] text-sm font-medium transition-colors">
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

  if (accountLoading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="w-10 h-10 border-3 border-red-500/30 border-t-red-500 rounded-full animate-spin" />
      </div>
    )
  }

  if (!account) {
    return <LoginScreen onAuth={handleUserAuth} />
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

      <div className="fixed bottom-5 left-5 z-40 flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white py-1.5 pl-4 pr-1.5 text-xs text-[#6B7280] shadow-lg" style={{ fontFamily: 'Poppins, sans-serif' }}>
        <span className="max-w-[160px] truncate font-medium">{account.email}</span>
        <button
          onClick={handleUserLogout}
          className="rounded-full bg-[#1B3A5C] px-3 py-1 font-semibold text-white transition-colors hover:bg-[#0F2C4D]"
        >
          Logout
        </button>
      </div>

      <button
        onClick={() => { setPendingChannel(null); setShowSubscribe(true) }}
        className="fixed bottom-5 right-5 z-40 rounded-full bg-[#FFD200] px-5 py-2.5 text-xs font-bold text-[#0F2C4D] shadow-lg transition-all hover:bg-[#FFE54B]"
        style={{ fontFamily: 'Poppins, sans-serif', boxShadow: '0 4px 16px rgba(255,210,0,.35)' }}
      >
        {subscribed ? `Premium · ${daysLeft}d left` : 'Subscribe'}
      </button>

      <SubscriptionModal
        open={showSubscribe}
        onClose={handleCloseSubscribe}
        onSubscribed={() => { refreshAccount() }}
        channelName={pendingChannel?.name}
      />
    </>
  )
}
