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
import { syncSubscriptionStatus, type ActiveSubscription } from './lib/subscription'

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
  const pendingPayment = !!subscription && subscription.status === 'PENDING_APPROVAL' && subscription.expiresAt <= Date.now()
  const upgradeName = subscribed ? (subscription?.plan === 'day' ? 'Week' : subscription?.plan === 'week' ? 'Month' : '') : ''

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
      if (me) {
        loadChannels()
        syncAccount().catch(() => {})
      }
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

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoginError('')
    if (await login(user, pass)) {
      createSession(pass)
      setAuthed(true)
    } else {
      setLoginError('Invalid username or password')
    }
  }

  function handleUserAuth(state: AccountState) {
    setAccount(state.user)
    setSubscription(state.subscription)
    loadChannels()
    refreshAccount().catch(() => {})
    syncAccount().catch(() => {})
  }

  async function refreshAccount() {
    const me = await fetchMe()
    if (me) {
      setAccount(me.user)
      setSubscription(me.subscription)
    }
  }

  async function syncAccount() {
    try {
      const res = await syncSubscriptionStatus()
      if (!res || !res.ok) return
      if (res.paid && res.expiresAt) {
        setSubscription((prev) => ({
          plan: res.plan || prev?.plan || 'week',
          phone: res.phone || res.subscription?.phone || prev?.phone || '',
          orderId: res.orderId || res.subscription?.orderId || prev?.orderId || 'active',
          amount: res.amount || res.subscription?.amount || prev?.amount || 0,
          startedAt: res.subscription?.startedAt || prev?.startedAt || Date.now(),
          expiresAt: res.expiresAt!,
          status: 'SUCCESS',
          updatedAt: Date.now(),
          ...(prev?.previousExpiresAt ? { previousExpiresAt: prev.previousExpiresAt } : {}),
        }))
        return
      }
      if (res.pendingApproval) {
        setSubscription((prev) => {
          if (prev && prev.status === 'PENDING_APPROVAL' && prev.expiresAt > Date.now()) return prev
          return {
            plan: res.plan || prev?.plan || 'week',
            phone: res.phone || prev?.phone || '',
            orderId: res.orderId || prev?.orderId || '',
            amount: res.amount || prev?.amount || 0,
            startedAt: prev?.startedAt || Date.now(),
            expiresAt: res.expiresAt || prev?.expiresAt || 0,
            status: 'PENDING_APPROVAL',
            updatedAt: Date.now(),
            ...(prev?.previousExpiresAt ? { previousExpiresAt: prev.previousExpiresAt } : {}),
          }
        })
      }
    } catch {
      // ignore sync failures
    }
  }

  function handleSubscribed(sub: ActiveSubscription) {
    setSubscription((prev) => ({
      plan: sub.plan,
      phone: sub.phone,
      orderId: sub.orderId,
      amount: prev?.amount || 0,
      startedAt: sub.startedAt,
      expiresAt: sub.expiresAt,
      status: 'SUCCESS',
      updatedAt: Date.now(),
      ...(prev?.previousExpiresAt ? { previousExpiresAt: prev.previousExpiresAt } : {}),
    }))
    refreshAccount().catch(() => {})
  }

  useEffect(() => {
    if (!account) return
    const refresh = () => { syncAccount().catch(() => {}) }
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.email])

  useEffect(() => {
    if (!account) return
    if (!subscription || subscription.status !== 'PENDING_APPROVAL' || subscription.expiresAt > Date.now()) return
    const id = window.setInterval(() => { syncAccount().catch(() => {}) }, 10000)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.email, subscription?.status, subscription?.expiresAt])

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
    refreshAccount().catch(() => {})
    syncAccount().catch(() => {})
  }

  if (showAdmin && !authed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0d0e11]" style={{ fontFamily: 'Poppins, sans-serif' }}>
        <div className="w-full max-w-sm mx-4">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-extrabold text-[#f7f5f2]" style={{ fontWeight: 800 }}>
              <span className="text-[#e5573f]">KI</span>TONGA TV
            </h1>
            <p className="text-[#92939a] text-sm font-medium mt-1">Admin Panel</p>
          </div>
          <form onSubmit={handleAdminLogin} className="bg-[#1b1c20] border border-[#2a2b30] rounded-3xl p-6 space-y-4 shadow-lg" style={{ boxShadow: '0 4px 24px rgba(0,0,0,.25)' }}>
            <div>
              <label className="block text-xs font-semibold text-[#92939a] mb-1">Username</label>
              <input type="text" value={user} onChange={(e) => setUser(e.target.value)}
                className="w-full bg-[#151619] border border-[#2a2b30] rounded-xl px-4 py-2.5 text-sm text-[#f7f5f2] focus:outline-none focus:border-[#e5573f] transition-colors"
                placeholder="Enter username" autoComplete="username" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#92939a] mb-1">Password</label>
              <input type="password" value={pass} onChange={(e) => setPass(e.target.value)}
                className="w-full bg-[#151619] border border-[#2a2b30] rounded-xl px-4 py-2.5 text-sm text-[#f7f5f2] focus:outline-none focus:border-[#e5573f] transition-colors"
                placeholder="Enter password" autoComplete="current-password" />
            </div>
            {loginError && (
              <p className="text-[#e5573f] text-sm text-center font-medium">{loginError}</p>
            )}
            <button type="submit"
              className="w-full bg-[#e5573f] hover:bg-[#f0634a] text-white rounded-xl py-2.5 text-sm font-bold transition-colors"
              style={{ boxShadow: '0 4px 16px rgba(229,87,63,.3)' }}>
              Login
            </button>
          </form>
          <div className="text-center mt-4">
            <a href="/" className="text-[#6B7280] hover:text-[#e5573f] text-sm font-medium transition-colors">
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
      <ChannelGrid
        channels={channels}
        onPlay={handlePlay}
        onSubscribe={() => { setPendingChannel(null); setShowSubscribe(true) }}
        userEmail={account.email}
        daysLeft={daysLeft}
        subscribed={subscribed}
        plan={subscription?.plan}
      />

      <div className="fixed bottom-5 left-5 z-40 flex items-center gap-2 rounded-full border border-[#2a2b30] bg-[#0d0e11] py-1.5 pl-4 pr-1.5 text-xs text-[#92939a] shadow-lg" style={{ fontFamily: 'Poppins, sans-serif' }}>
        <span className="max-w-[160px] truncate font-medium">{account.email}</span>
        <button
          onClick={handleUserLogout}
          className="rounded-full bg-[#1b1c20] px-3 py-1 font-semibold text-[#f7f5f2] transition-colors hover:bg-[#e5573f] hover:text-white"
        >
          Logout
        </button>
      </div>

      <button
        onClick={() => { setPendingChannel(null); setShowSubscribe(true) }}
        className="fixed bottom-5 right-5 z-40 rounded-full bg-[#e5573f] px-5 py-2.5 text-xs font-bold text-white shadow-lg transition-all hover:bg-[#f0634a]"
        style={{ fontFamily: 'Poppins, sans-serif', boxShadow: '0 4px 16px rgba(229,87,63,.35)' }}
      >
        {pendingPayment ? 'Payment pending' : subscribed ? (upgradeName ? `Upgrade to ${upgradeName}` : `Premium · ${daysLeft}d left`) : 'Subscribe'}
      </button>

      <SubscriptionModal
        open={showSubscribe}
        onClose={handleCloseSubscribe}
        onSubscribed={handleSubscribed}
        channelName={pendingChannel?.name}
        currentSubscription={subscription}
      />
    </>
  )
}
