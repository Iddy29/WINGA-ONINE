import { useState, useEffect } from 'react'
import { ArrowLeft, Globe, KeyRound, LogOut, Radio, Tag, Tv2, Users } from 'lucide-react'
import type { Channel } from '../lib/types'
import { CATEGORIES, LINK_TYPES } from '../lib/types'
import { getChannels, addChannel, updateChannel, deleteChannel, getTokenInfo, setManualToken, startTokenRefresh } from '../lib/api'
import { fetchClverChannels, clverToChannel, getClverKey, setClverKey, CLVER_BASE, CLVER_DEFAULT_KEY } from '../lib/clver'
import type { ClverCatalog, ClverChannel } from '../lib/clver'
import { fetchAdminAccounts, adminActivateSubscription, adminDeactivateSubscription, adminSetUserBanned, fetchAdminPlans, saveAdminPlans } from '../lib/account'
import type { AdminAccount, PlanSetting } from '../lib/account'
import { getAdminPass } from '../lib/auth'
import { getChannelSource, setChannelSource } from '../lib/source'
import type { ChannelSource } from '../lib/source'

const PLAN_LABELS: Record<string, string> = {
  day: '1 Day',
  week: '1 Week',
  month: '1 Month',
}

interface Props {
  onLogout: () => void
}

export default function AdminPanel({ onLogout }: Props) {
  const [channels, setChannels] = useState<Channel[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Channel | null>(null)
  const [tokenInfo, setTokenInfoState] = useState(getTokenInfo())
  const [manualToken, setManualTokenState] = useState('')
  const [tokenMsg, setTokenMsg] = useState('')
  const [activeTab, setActiveTab] = useState<'token' | 'channels' | 'api' | 'accounts' | 'pricing'>('api')
  const [pricingPlans, setPricingPlans] = useState<Record<string, PlanSetting>>({})
  const [pricingLoading, setPricingLoading] = useState(false)
  const [pricingSaving, setPricingSaving] = useState(false)
  const [pricingMsg, setPricingMsg] = useState('')
  const [pricingError, setPricingError] = useState('')
  const [channelSource, setChannelSourceState] = useState<ChannelSource>(getChannelSource())
  const [accounts, setAccounts] = useState<AdminAccount[]>([])
  const [accountsLoading, setAccountsLoading] = useState(false)
  const [accountsError, setAccountsError] = useState('')
  const [accountsFilter, setAccountsFilter] = useState<'all' | 'paid' | 'active'>('all')
  const [accountStats, setAccountStats] = useState({ total: 0, paid: 0, active: 0 })
  const [activationPlans, setActivationPlans] = useState<Record<string, 'day' | 'week' | 'month'>>({})
  const [activatingEmail, setActivatingEmail] = useState('')
  const [activationMsg, setActivationMsg] = useState('')
  const [activationError, setActivationError] = useState('')
  const [banningEmail, setBanningEmail] = useState('')
  const [apiKey, setApiKeyState] = useState(getClverKey())
  const [apiCatalog, setApiCatalog] = useState<ClverCatalog | null>(null)
  const [apiLoading, setApiLoading] = useState(false)
  const [apiError, setApiError] = useState('')
  const [apiMsg, setApiMsg] = useState('')
  const [apiSearch, setApiSearch] = useState('')
  const [apiCategory, setApiCategory] = useState('All')

  const emptyChannel: Omit<Channel, 'id' | 'createdAt'> = {
    name: '', streamUrl: '', iconUrl: '', category: 'General',
    linkType: 'HLS', drmKid: '', drmKey: '',
    isActive: true, requiresPayment: false, order: 0,
    visibleOnWebsite: true, hidden: false, nativeHls: false,
  }

  const [form, setForm] = useState(emptyChannel)

  useEffect(() => {
    loadChannels()
    const stopRefresh = channelSource === 'cdn' ? startTokenRefresh() : () => {}
    const interval = setInterval(() => setTokenInfoState(getTokenInfo()), 5000)
    return () => { clearInterval(interval); stopRefresh() }
  }, [channelSource])

  useEffect(() => {
    if (activeTab === 'accounts') loadAccounts()
    if (activeTab === 'pricing') loadPricing()
  }, [activeTab])

  useEffect(() => {
    loadAccounts()
  }, [])

  async function loadPricing() {
    setPricingLoading(true)
    setPricingError('')
    try {
      const plans = await fetchAdminPlans(getAdminPass())
      setPricingPlans(plans)
    } catch (e) {
      setPricingError(e instanceof Error ? e.message : String(e))
    } finally {
      setPricingLoading(false)
    }
  }

  async function handleSavePricing() {
    setPricingSaving(true)
    setPricingMsg('')
    setPricingError('')
    try {
      const updated = await saveAdminPlans(getAdminPass(), pricingPlans)
      setPricingPlans(updated)
      setPricingMsg('Prices and offers saved')
      setTimeout(() => setPricingMsg(''), 3000)
    } catch (e) {
      setPricingError(e instanceof Error ? e.message : String(e))
    } finally {
      setPricingSaving(false)
    }
  }

  function updatePricing(key: string, field: 'amount' | 'offer', value: number | null) {
    setPricingPlans((prev) => ({ ...prev, [key]: { ...prev[key], [field]: value } }))
  }

  async function loadChannels() {
    setLoading(true)
    const chs = await getChannels()
    setChannels(chs.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)))
    setLoading(false)
  }

  async function loadAccounts() {
    setAccountsLoading(true)
    setAccountsError('')
    try {
      const data = await fetchAdminAccounts(getAdminPass())
      setAccounts(data.accounts)
      setAccountStats({ total: data.total, paid: data.paid, active: data.active })
    } catch (e) {
      setAccountsError(e instanceof Error ? e.message : String(e))
    } finally {
      setAccountsLoading(false)
    }
  }

  async function handleActivate(email: string) {
    const plan = activationPlans[email] || 'week'
    if (!confirm(`Activate ${PLAN_LABELS[plan]} subscription for ${email}?`)) return
    setActivatingEmail(email)
    setActivationMsg('')
    setActivationError('')
    try {
      await adminActivateSubscription(getAdminPass(), email, plan)
      setActivationMsg(`Activated ${PLAN_LABELS[plan]} for ${email}`)
      await loadAccounts()
    } catch (e) {
      setActivationError(e instanceof Error ? e.message : String(e))
    } finally {
      setActivatingEmail('')
    }
  }

  async function handleDeactivate(email: string) {
    if (!confirm(`Deactivate the subscription for ${email}?`)) return
    setActivatingEmail(email)
    setActivationMsg('')
    setActivationError('')
    try {
      await adminDeactivateSubscription(getAdminPass(), email)
      setActivationMsg(`Deactivated subscription for ${email}`)
      await loadAccounts()
    } catch (e) {
      setActivationError(e instanceof Error ? e.message : String(e))
    } finally {
      setActivatingEmail('')
    }
  }

  async function handleBan(email: string, banned: boolean) {
    if (!confirm(banned ? `Ban ${email}? They will no longer be able to log in.` : `Unban ${email}? They will be able to log in again.`)) return
    setBanningEmail(email)
    setActivationMsg('')
    setActivationError('')
    try {
      await adminSetUserBanned(getAdminPass(), email, banned)
      setActivationMsg(banned ? `Banned ${email}` : `Unbanned ${email}`)
      await loadAccounts()
    } catch (e) {
      setActivationError(e instanceof Error ? e.message : String(e))
    } finally {
      setBanningEmail('')
    }
  }

  function startEdit(ch: Channel) {
    setEditing(ch)
    setForm({
      name: ch.name, streamUrl: ch.streamUrl, iconUrl: ch.iconUrl,
      category: ch.category, linkType: ch.linkType,
      drmKid: ch.drmKid, drmKey: ch.drmKey,
      isActive: ch.isActive, requiresPayment: ch.requiresPayment,
      order: ch.order, visibleOnWebsite: ch.visibleOnWebsite, hidden: ch.hidden,
      nativeHls: ch.nativeHls || false,
    })
  }

  function cancelEdit() {
    setEditing(null)
    setForm(emptyChannel)
  }

  async function handleSave() {
    if (!form.name || !form.streamUrl) return
    if (editing) {
      await updateChannel(editing.id!, form)
    } else {
      await addChannel(form)
    }
    cancelEdit()
    await loadChannels()
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this channel?')) return
    await deleteChannel(id)
    await loadChannels()
  }

  function updateField<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function handleSetToken() {
    if (!manualToken.trim()) return
    const ok = setManualToken(manualToken.trim())
    if (ok) {
      setTokenMsg('Token set successfully')
      setTokenInfoState(getTokenInfo())
      setManualTokenState('')
      setTimeout(() => setTokenMsg(''), 3000)
    } else {
      setTokenMsg('Invalid token format')
      setTimeout(() => setTokenMsg(''), 3000)
    }
  }

  async function loadApiChannels() {
    const key = apiKey.trim()
    if (!key) { setApiError('Enter an API key'); return }
    setApiLoading(true)
    setApiError('')
    setApiMsg('')
    try {
      setClverKey(key)
      const catalog = await fetchClverChannels(key)
      setApiCatalog(catalog)
      setApiMsg(`API OK — ${catalog.total} channel${catalog.total === 1 ? '' : 's'} available`)
    } catch (e) {
      setApiCatalog(null)
      setApiError(e instanceof Error ? e.message : String(e))
    } finally {
      setApiLoading(false)
    }
  }

  async function importApiChannel(ch: ClverChannel) {
    await addChannel(clverToChannel(ch, channels.length + 1))
    await loadChannels()
    setApiMsg(`Added "${ch.name}" to your channels`)
  }

  async function importAllApiChannels() {
    const list = filteredApiChannels
    if (list.length === 0) return
    let order = channels.length + 1
    for (const ch of list) {
      await addChannel(clverToChannel(ch, order++))
    }
    await loadChannels()
    setApiMsg(`Added ${list.length} API channel${list.length === 1 ? '' : 's'}`)
  }

  const apiChannels = apiCatalog?.channels ?? []
  const apiCategories = ['All', ...Array.from(new Set(apiChannels.map((c) => c.category))).sort()]
  const filteredApiChannels = apiChannels.filter((ch) => {
    const matchesCategory = apiCategory === 'All' || ch.category === apiCategory
    const matchesSearch = ch.name.toLowerCase().includes(apiSearch.trim().toLowerCase())
    return matchesCategory && matchesSearch
  })
  const filteredAccounts = accounts.filter((account) => {
    if (accountsFilter === 'paid') return !!account.subscription
    if (accountsFilter === 'active') return account.active
    return true
  })

  const tokenCountdown = tokenInfo.expiresAt
    ? Math.max(0, Math.round((tokenInfo.expiresAt.getTime() - Date.now()) / 60000))
    : null

  return (
    <div className="min-h-screen text-white bg-[radial-gradient(1200px_600px_at_50%_-100px,#0E1524_0%,#070A12_55%,#05070D_100%)]">
      <header className="sticky top-0 z-40 bg-[#080B12]/95 backdrop-blur-xl border-b border-[#1A2235]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <a href="/" className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#131A2B] border border-[#1A2235] text-[#8893A5] hover:text-white hover:border-[#FFD400]/40 transition-colors" aria-label="Back to site">
              <ArrowLeft size={18} />
            </a>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFD400] text-[#05070D]"><Tv2 size={18} /></span>
            <div className="leading-tight">
              <h1 className="text-sm font-extrabold tracking-tight text-white">KITONGA <span className="text-[#FFD400]">TV</span></h1>
              <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#8893A5]">Admin Panel</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#1A2235] bg-[#0D1220] px-3 py-1.5 text-[11px] font-semibold text-[#8893A5]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" /> {channels.length} channels
            </span>
            <button onClick={onLogout} className="inline-flex items-center gap-1.5 rounded-xl bg-[#131A2B] border border-[#1A2235] px-3 py-2 text-xs font-semibold text-[#C7CDD8] hover:bg-[#E50914] hover:border-[#E50914] hover:text-white transition-colors">
              <LogOut size={14} /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
          <div className="rounded-2xl border border-[#1A2235] border-t-2 border-t-[#3B82F6] bg-[#0D1220] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8893A5]">Channels</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#131A2B] text-[#FFD400]"><Tv2 size={15} /></span>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-white">{channels.length}</p>
          </div>
          <div className="rounded-2xl border border-[#1A2235] border-t-2 border-t-[#8B5CF6] bg-[#0D1220] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8893A5]">Accounts</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#131A2B] text-[#8893A5]"><Users size={15} /></span>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-white">{accountStats.total}</p>
          </div>
          <div className="rounded-2xl border border-[#1A2235] border-t-2 border-t-[#FFD400] bg-[#0D1220] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8893A5]">Paid accounts</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#131A2B] text-[#FFD400]"><Tag size={15} /></span>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#FFD400]">{accountStats.paid}</p>
          </div>
          <div className="rounded-2xl border border-[#1A2235] border-t-2 border-t-[#22C55E] bg-[#0D1220] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8893A5]">Active subs</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#131A2B] text-[#22C55E]"><KeyRound size={15} /></span>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#22C55E]">{accountStats.active}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-6 rounded-2xl border border-[#1A2235] border-l-4 border-l-[#FFD400] bg-[#0D1220] p-3">
          <span className="inline-flex items-center gap-1.5 px-1 text-xs font-semibold text-[#8893A5]"><Radio size={14} /> Channel source</span>
          <div className="flex gap-1 rounded-xl bg-[#05070D] p-1">
            <button
              onClick={() => { setChannelSource('api'); setChannelSourceState('api') }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${channelSource === 'api' ? 'bg-[#FFD400] text-[#05070D]' : 'text-[#8893A5] hover:text-white'}`}
            >
              API (priority)
            </button>
            <button
              onClick={() => { setChannelSource('cdn'); setChannelSourceState('cdn') }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${channelSource === 'cdn' ? 'bg-[#FFD400] text-[#05070D]' : 'text-[#8893A5] hover:text-white'}`}
            >
              CDN token (fallback)
            </button>
          </div>
          <span className="ml-auto text-[11px] text-[#6B7280]">
            {channelSource === 'api'
              ? 'API channels load first. CDN token is only used if the API is unavailable.'
              : 'CDN-token channels are used. API is skipped to avoid conflicts.'}
          </span>
        </div>

        <div className="flex gap-1.5 mb-6 overflow-x-auto pb-1 scrollbar-none rounded-2xl border border-[#1A2235] border-l-4 border-l-[#3B82F6] bg-[#0D1220] p-1.5">
          {([
            { id: 'token', label: 'Token Dashboard', icon: KeyRound },
            { id: 'channels', label: 'Channel Manager', icon: Tv2 },
            { id: 'api', label: 'API Channels', icon: Globe },
            { id: 'accounts', label: 'Paid Accounts', icon: Users },
            { id: 'pricing', label: 'Pricing & Offers', icon: Tag },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all ${
                activeTab === id
                  ? 'bg-[#FFD400] text-[#05070D] shadow-lg shadow-[#FFD400]/10'
                  : 'text-[#8893A5] hover:text-white hover:bg-[#131A2B]'
              }`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        {activeTab === 'token' && (
          <>
            <div className="bg-[#0D1220] border border-[#1A2235] rounded-2xl p-6 mb-6">
              <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
                <div className={`w-2.5 h-2.5 rounded-full ${tokenInfo.expired ? 'bg-red-500 animate-pulse' : 'bg-green-500'}`} />
                CDN Token Status
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4 text-sm">
                <div className="bg-[#131A2B] rounded-xl p-3">
                  <div className="text-xs text-[#8893A5] mb-1">Status</div>
                  <div className={`text-lg font-bold ${tokenInfo.expired ? 'text-[#FF6B72]' : 'text-[#22C55E]'}`}>
                    {tokenInfo.expired ? 'EXPIRED' : 'ACTIVE'}
                  </div>
                </div>
                <div className="bg-[#131A2B] rounded-xl p-3">
                  <div className="text-xs text-[#8893A5] mb-1">Expires</div>
                  <div className="text-sm text-white font-semibold">
                    {tokenInfo.expiresAt ? tokenInfo.expiresAt.toLocaleString() : 'Unknown'}
                  </div>
                </div>
                <div className="bg-[#131A2B] rounded-xl p-3">
                  <div className="text-xs text-[#8893A5] mb-1">Time Left</div>
                  <div className={`text-lg font-bold ${tokenCountdown !== null && tokenCountdown < 30 ? 'text-[#FFD400]' : 'text-white'}`}>
                    {tokenCountdown !== null ? `${tokenCountdown} min` : 'N/A'}
                  </div>
                </div>
                <div className="bg-[#131A2B] rounded-xl p-3">
                  <div className="text-xs text-[#8893A5] mb-1">IP</div>
                  <div className="text-sm text-white font-mono">{tokenInfo.ip || 'No IP lock'}</div>
                </div>
              </div>

              {tokenCountdown !== null && tokenCountdown < 30 && !tokenInfo.expired && (
                <div className="bg-yellow-900/50 border border-yellow-700 rounded-xl p-3 mb-4 text-sm text-[#FFD400]">
                  Token expires in {tokenCountdown} minutes. Streams may stop soon. Paste a fresh token below or wait for auto-refresh.
                </div>
              )}

              {tokenInfo.expired && (
                <div className="bg-red-900/50 border border-red-700 rounded-xl p-3 mb-4 text-sm text-[#FF8A90]">
                  Token is EXPIRED. DRM channels will not work. Paste a fresh token below.
                </div>
              )}

              {tokenInfo.token && (
                <div className="mb-4 bg-[#131A2B] rounded-xl p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-[#8893A5]">Current Token</span>
                    <button onClick={() => navigator.clipboard.writeText(tokenInfo.token!)}
                      className="text-xs text-[#8893A5] hover:text-[#C7CDD8] transition-colors">Copy</button>
                  </div>
                  <div className="text-xs text-[#C7CDD8] font-mono break-all">{tokenInfo.token.slice(0, 80)}...</div>
                </div>
              )}

              <div className="flex gap-3 items-start">
                <input
                  type="text"
                  value={manualToken}
                  onChange={(e) => setManualTokenState(e.target.value)}
                  placeholder="Paste fresh cdntoken here..."
                  className="flex-1 bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-red-500/50 placeholder-[#6B7280]"
                />
                <button
                  onClick={handleSetToken}
                  className="px-4 py-2 bg-[#E50914] hover:bg-[#C40812] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Set Token
                </button>
              </div>
              {tokenMsg && <div className="mt-2 text-xs text-[#FFD400]">{tokenMsg}</div>}
            </div>

            <div className="bg-[#0D1220] border border-[#1A2235] rounded-2xl p-6">
              <h2 className="text-lg font-bold mb-3">Token Source Info</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="bg-[#131A2B] rounded-xl p-4">
                  <div className="text-xs text-[#8893A5] mb-2">Firestore</div>
                  <div className="text-xs text-[#C7CDD8] font-mono">revontech-6c62d/tokens</div>
                  <div className="text-xs text-[#8893A5] mt-1">Auto-fetched every 60 seconds when CDN source is active</div>
                </div>
                <div className="bg-[#131A2B] rounded-xl p-4">
                  <div className="text-xs text-[#8893A5] mb-2">Fallback</div>
                  <div className="text-xs text-[#C7CDD8] font-mono">embedded CDN channels</div>
                  <div className="text-xs text-[#8893A5] mt-1">Used only when the CDN token source is selected</div>
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'channels' && (
          <>
            <div className="bg-[#0D1220] border border-[#1A2235] rounded-2xl p-6 mb-8">
              <h2 className="text-lg font-bold mb-4">{editing ? `Edit: ${editing.name}` : 'Add New Channel'}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8893A5] mb-1">Name</label>
                  <input type="text" value={form.name} onChange={(e) => updateField('name', e.target.value)}
                    className="w-full bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8893A5] mb-1">Stream URL</label>
                  <input type="text" value={form.streamUrl}
                    onChange={(e) => {
                      const value = e.target.value
                      updateField('streamUrl', value)
                      if (/\.m3u8(\?|$)/i.test(value)) updateField('linkType', 'M3U8')
                      else if (/\.mpd(\?|$)/i.test(value)) updateField('linkType', 'DASH')
                    }}
                    placeholder="https://example.com/live/playlist.m3u8"
                    className="w-full bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
                  <p className="text-[11px] text-[#8893A5] mt-1">Supports .m3u8 (HLS). Use an H.264 link — HEVC/H.265 won't play in most browsers.</p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8893A5] mb-1">Icon URL</label>
                  <input type="text" value={form.iconUrl} onChange={(e) => updateField('iconUrl', e.target.value)}
                    className="w-full bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8893A5] mb-1">Category</label>
                  <select value={form.category} onChange={(e) => updateField('category', e.target.value)}
                    className="w-full bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50">
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8893A5] mb-1">Link Type</label>
                  <select value={form.linkType} onChange={(e) => updateField('linkType', e.target.value as Channel['linkType'])}
                    className="w-full bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50">
                    {LINK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8893A5] mb-1">Order</label>
                  <input type="number" value={form.order} onChange={(e) => updateField('order', parseInt(e.target.value) || 0)}
                    className="w-full bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
                </div>
                {form.linkType === 'DRM' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#8893A5] mb-1">DRM Key ID (kid)</label>
                      <input type="text" value={form.drmKid} onChange={(e) => updateField('drmKid', e.target.value)}
                        className="w-full bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-red-500/50" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#8893A5] mb-1">DRM Key</label>
                      <input type="text" value={form.drmKey} onChange={(e) => updateField('drmKey', e.target.value)}
                        className="w-full bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-red-500/50" />
                    </div>
                  </>
                )}
              </div>
              <div className="flex flex-wrap gap-3 mt-4">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.isActive} onChange={(e) => updateField('isActive', e.target.checked)}
                    className="rounded accent-red-600" /> Active
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.requiresPayment} onChange={(e) => updateField('requiresPayment', e.target.checked)}
                    className="rounded accent-red-600" /> Requires Payment
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.visibleOnWebsite} onChange={(e) => updateField('visibleOnWebsite', e.target.checked)}
                    className="rounded accent-red-600" /> Visible on Website
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.hidden} onChange={(e) => updateField('hidden', e.target.checked)}
                    className="rounded accent-red-600" /> Hidden
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.nativeHls || false} onChange={(e) => updateField('nativeHls', e.target.checked)}
                    className="rounded accent-red-600" /> Native HLS (Safari/TV)
                </label>
              </div>
              <div className="flex gap-3 mt-4">
                <button onClick={handleSave}
                  className="px-4 py-2 bg-[#E50914] hover:bg-[#C40812] rounded-lg text-sm font-semibold transition-colors">
                  {editing ? 'Update Channel' : 'Add Channel'}
                </button>
                {editing && (
                  <button onClick={cancelEdit}
                    className="px-4 py-2 bg-[#1A2235] hover:bg-[#283244] rounded-lg text-sm transition-colors">
                    Cancel
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="text-center py-10 text-[#8893A5]">Loading channels...</div>
            ) : (
              <div className="space-y-2">
                {channels.map((ch) => (
                  <div key={ch.id} className="bg-[#0D1220] border border-[#1A2235] rounded-xl p-4 flex items-center gap-4">
                    <div className="w-16 h-10 bg-[#131A2B] rounded-lg overflow-hidden flex-shrink-0">
                      {ch.iconUrl ? (
                        <img src={ch.iconUrl} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#6B7280] text-lg">📺</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold truncate">{ch.name}</p>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${ch.linkType === 'DRM' ? 'bg-yellow-600/30 text-[#FFD400]' : ch.linkType === 'DASH' ? 'bg-blue-600/30 text-blue-400' : 'bg-[#16A34A]/30 text-[#22C55E]'}`}>
                          {ch.linkType}
                        </span>
                        {ch.requiresPayment && <span className="text-[10px] font-bold bg-[#E50914]/30 text-[#FF6B72] px-1.5 py-0.5 rounded">PAID</span>}
                        {!ch.isActive && <span className="text-[10px] font-bold bg-[#283244]/30 text-[#8893A5] px-1.5 py-0.5 rounded">INACTIVE</span>}
                        {ch.hidden && <span className="text-[10px] font-bold bg-purple-600/30 text-purple-400 px-1.5 py-0.5 rounded">HIDDEN</span>}
                        {ch.nativeHls && <span className="text-[10px] font-bold bg-cyan-600/30 text-cyan-300 px-1.5 py-0.5 rounded">NATIVE</span>}
                      </div>
                      <p className="text-[11px] text-[#8893A5] mt-0.5 truncate">{ch.streamUrl}</p>
                      <p className="text-[10px] text-[#6B7280] mt-0.5">{ch.category} · Order: {ch.order}</p>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      {ch.id?.startsWith('clver_') ? (
                        <span className="px-2 py-1.5 text-[10px] font-semibold text-[#8893A5]">API channel</span>
                      ) : (
                        <>
                          <button onClick={() => startEdit(ch)}
                            className="px-3 py-1.5 bg-[#131A2B] hover:bg-[#1A2235] rounded-lg text-xs transition-colors">
                            Edit
                          </button>
                          <button onClick={() => handleDelete(ch.id!)}
                            className="px-3 py-1.5 bg-red-900/30 hover:bg-red-900/50 text-[#FF6B72] rounded-lg text-xs transition-colors">
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'api' && (
          <>
            <div className="bg-[#0D1220] border border-[#1A2235] rounded-2xl p-6 mb-6">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <div className={`w-2.5 h-2.5 rounded-full ${apiCatalog ? 'bg-green-500' : 'bg-[#283244]'}`} />
                    API Source
                  </h2>
                  <p className="text-xs text-[#8893A5] mt-1">
                    Fetch the live channel catalog from <span className="font-mono text-[#8893A5]">{CLVER_BASE}</span>.
                    If the API returns OK, its channels are listed below.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-start">
                <input
                  type="text"
                  value={apiKey}
                  onChange={(e) => setApiKeyState(e.target.value)}
                  placeholder="Paste API key (dev_pub_...)"
                  className="flex-1 bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-red-500/50 placeholder-[#6B7280]"
                />
                <button
                  onClick={loadApiChannels}
                  disabled={apiLoading}
                  className="px-4 py-2 bg-[#E50914] hover:bg-[#C40812] disabled:opacity-60 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  {apiLoading ? 'Connecting...' : 'Load API Channels'}
                </button>
                <button
                  onClick={() => { setApiKeyState(CLVER_DEFAULT_KEY); setClverKey(CLVER_DEFAULT_KEY) }}
                  className="px-3 py-2 bg-[#131A2B] hover:bg-[#1A2235] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
                  title="Use the default developer key"
                >
                  Use Default
                </button>
              </div>

              {apiError && (
                <div className="mt-4 bg-red-900/40 border border-red-700 rounded-xl p-3 text-sm text-[#FF8A90]">
                  {apiError}
                </div>
              )}
              {apiMsg && !apiError && (
                <div className="mt-4 bg-green-900/30 border border-green-700/60 rounded-xl p-3 text-sm text-green-300">
                  {apiMsg}
                </div>
              )}

              {apiCatalog && (
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#8893A5]">
                  <span className="bg-[#131A2B] rounded-lg px-2.5 py-1.5">
                    Developer: <span className="text-white font-semibold">{apiCatalog.developer?.name || 'unknown'}</span>
                  </span>
                  <span className={`rounded-lg px-2.5 py-1.5 ${apiCatalog.developer?.status === 'active' ? 'bg-[#16A34A]/20 text-[#22C55E]' : 'bg-yellow-600/20 text-[#FFD400]'}`}>
                    {apiCatalog.developer?.status || 'unknown'}
                  </span>
                  <span className="bg-[#131A2B] rounded-lg px-2.5 py-1.5">
                    Total: <span className="text-white font-semibold">{apiCatalog.total}</span>
                  </span>
                </div>
              )}
            </div>

            {apiCatalog && (
              <div className="bg-[#0D1220] border border-[#1A2235] rounded-2xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
                  <div className="flex-1">
                    <h2 className="text-lg font-bold">API Channels</h2>
                    <p className="text-xs text-[#8893A5] mt-0.5">{filteredApiChannels.length} of {apiChannels.length} shown</p>
                  </div>
                  <input
                    type="text"
                    value={apiSearch}
                    onChange={(e) => setApiSearch(e.target.value)}
                    placeholder="Search API channels..."
                    className="bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50 placeholder-[#6B7280]"
                  />
                  <select
                    value={apiCategory}
                    onChange={(e) => setApiCategory(e.target.value)}
                    className="bg-[#131A2B] border border-[#1A2235] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50"
                  >
                    {apiCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <button
                    onClick={importAllApiChannels}
                    className="px-4 py-2 bg-[#E50914] hover:bg-[#C40812] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Add All ({filteredApiChannels.length})
                  </button>
                </div>

                {filteredApiChannels.length === 0 ? (
                  <div className="text-center py-10 text-[#8893A5] text-sm">No API channels match your filter.</div>
                ) : (
                  <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
                    {filteredApiChannels.map((ch) => (
                      <div key={ch.id} className="bg-[#131A2B]/60 border border-[#1A2235] rounded-xl p-3 flex items-center gap-3">
                        <div className="w-14 h-9 bg-[#131A2B] rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center">
                          {ch.logo ? (
                            <img src={ch.logo} alt="" className="w-full h-full object-contain" onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden' }} />
                          ) : (
                            <span className="text-[#6B7280] text-lg">📺</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold truncate">{ch.name}</p>
                            <span className="text-[10px] font-bold bg-[#1A2235]/60 text-[#C7CDD8] px-1.5 py-0.5 rounded">
                              {ch.category}
                            </span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${ch.type === 'dash' ? 'bg-blue-600/30 text-blue-400' : 'bg-[#16A34A]/30 text-[#22C55E]'}`}>
                              {(ch.type || 'hls').toUpperCase()}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#8893A5] mt-0.5 truncate">{ch.description || ch.stream_endpoint}</p>
                        </div>
                        <button
                          onClick={() => importApiChannel(ch)}
                          className="px-3 py-1.5 bg-[#E50914] hover:bg-[#C40812] rounded-lg text-xs font-semibold transition-colors flex-shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {activeTab === 'accounts' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              <div className="bg-[#0D1220] border border-[#1A2235] rounded-2xl p-5">
                <div className="text-xs text-[#8893A5] mb-1">Registered accounts</div>
                <div className="text-2xl font-black">{accountStats.total}</div>
              </div>
              <div className="bg-[#0D1220] border border-[#1A2235] rounded-2xl p-5">
                <div className="text-xs text-[#8893A5] mb-1">Paid accounts</div>
                <div className="text-2xl font-black text-[#FFD400]">{accountStats.paid}</div>
              </div>
              <div className="bg-[#0D1220] border border-[#1A2235] rounded-2xl p-5">
                <div className="text-xs text-[#8893A5] mb-1">Active subscriptions</div>
                <div className="text-2xl font-black text-[#22C55E]">{accountStats.active}</div>
              </div>
            </div>

            <div className="bg-[#0D1220] border border-[#1A2235] rounded-2xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
                <div className="flex-1">
                  <h2 className="text-lg font-bold">Accounts & Subscriptions</h2>
                  <p className="text-xs text-[#8893A5] mt-0.5">Every registered user and their payment plan. The admin account is not listed.</p>
                </div>
                <div className="flex gap-2">
                  {(['all', 'paid', 'active'] as const).map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setAccountsFilter(filter)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${accountsFilter === filter ? 'bg-[#E50914] text-white' : 'bg-[#131A2B] text-[#8893A5] hover:bg-[#1A2235]'}`}
                    >
                      {filter}
                    </button>
                  ))}
                  <button onClick={loadAccounts} className="px-3 py-1.5 bg-[#131A2B] hover:bg-[#1A2235] rounded-lg text-xs font-semibold transition-colors">
                    Refresh
                  </button>
                </div>
              </div>

              {accountsError && (
                <div className="bg-red-900/40 border border-red-700 rounded-xl p-3 mb-4 text-sm text-[#FF8A90]">{accountsError}</div>
              )}
              {activationMsg && (
                <div className="bg-green-900/30 border border-green-700/60 rounded-xl p-3 mb-4 text-sm text-green-300">{activationMsg}</div>
              )}
              {activationError && (
                <div className="bg-red-900/40 border border-red-700 rounded-xl p-3 mb-4 text-sm text-[#FF8A90]">{activationError}</div>
              )}

              {accountsLoading ? (
                <div className="text-center py-10 text-[#8893A5] text-sm">Loading accounts...</div>
              ) : filteredAccounts.length === 0 ? (
                <div className="text-center py-10 text-[#8893A5] text-sm">No accounts to show.</div>
              ) : (
                <div className="space-y-2">
                  {filteredAccounts.map((account) => {
                    const selectedPlan = activationPlans[account.email] || 'week'
                    const subStatus = account.subscription?.status || ''
                    const isPending = subStatus === 'PENDING_APPROVAL' || subStatus === 'PENDING'
                    const isCancelled = subStatus === 'CANCELLED'
                    return (
                      <div key={account.uid} className="bg-[#131A2B]/60 border border-[#1A2235] rounded-xl">
                        <div className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold truncate">{account.email}</p>
                              {account.subscription && (
                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${account.active ? 'bg-[#16A34A]/30 text-[#22C55E]' : isPending ? 'bg-yellow-600/30 text-[#FFD400]' : 'bg-[#E50914]/30 text-[#FF6B72]'}`}>
                                  {account.active ? 'ACTIVE' : isPending ? 'PENDING' : isCancelled ? 'CANCELLED' : 'EXPIRED'}
                                </span>
                              )}
                              {account.banned && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E50914] text-white">BANNED</span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#8893A5] mt-0.5">
                              {account.name ? `${account.name} · ` : ''}Joined {new Date(account.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          {account.subscription ? (
                            <div className="sm:text-right text-[11px] text-[#8893A5] flex-shrink-0">
                              <p className="text-sm font-bold text-white">
                                {PLAN_LABELS[account.subscription.plan] || account.subscription.plan} · TZS {account.subscription.amount.toLocaleString()}
                              </p>
                              <p>{account.subscription.phone || 'No phone'}</p>
                              <p>{isPending ? 'Awaiting admin approval' : `Expires ${new Date(account.subscription.expiresAt).toLocaleString()}`}</p>
                              <p className="text-[10px] font-mono text-[#6B7280] truncate">{account.subscription.orderId}</p>
                            </div>
                          ) : (
                            <span className="text-xs text-[#6B7280] flex-shrink-0">No subscription</span>
                          )}
                        </div>
                        <div className="px-4 pb-4 pt-3 border-t border-[#1A2235]/70 flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold text-[#8893A5]">Manual package update</span>
                          <select
                            value={selectedPlan}
                            onChange={(e) => setActivationPlans((prev) => ({ ...prev, [account.email]: e.target.value as 'day' | 'week' | 'month' }))}
                            className="bg-[#0D1220] border border-[#1A2235] rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-red-500/50"
                          >
                            <option value="day">1 Day · TZS 1,000</option>
                            <option value="week">1 Week · TZS 3,000</option>
                            <option value="month">1 Month · TZS 5,000</option>
                          </select>
                          <button
                            onClick={() => handleActivate(account.email)}
                            disabled={activatingEmail === account.email}
                            className="px-3 py-1.5 bg-[#16A34A] hover:bg-green-700 disabled:opacity-60 rounded-lg text-xs font-semibold transition-colors"
                          >
                            {activatingEmail === account.email ? 'Working...' : account.active ? 'Extend / Confirm' : isPending ? 'Confirm payment' : 'Activate'}
                          </button>
                          {account.subscription && (
                            <button
                              onClick={() => handleDeactivate(account.email)}
                              disabled={activatingEmail === account.email}
                              className="px-3 py-1.5 bg-red-900/40 hover:bg-red-900/60 disabled:opacity-60 text-[#FF8A90] rounded-lg text-xs font-semibold transition-colors"
                            >
                              Deactivate
                            </button>
                          )}
                          <button
                            onClick={() => handleBan(account.email, !account.banned)}
                            disabled={banningEmail === account.email}
                            className={`ml-auto px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 ${
                              account.banned
                                ? 'bg-[#16A34A]/20 text-[#22C55E] hover:bg-[#16A34A]/40'
                                : 'bg-[#E50914]/20 text-[#FF6B72] hover:bg-[#E50914]/40'
                            }`}
                          >
                            {banningEmail === account.email ? 'Working...' : account.banned ? 'Unban user' : 'Ban user'}
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'pricing' && (
          <>
            <div className="bg-[#0D1220] border border-[#1A2235] rounded-2xl p-6">
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-lg font-bold text-white">Subscription Pricing &amp; Offers</h2>
                  <p className="text-xs text-[#8893A5] mt-1">Set the price for each plan. If an offer price is set, customers pay the offer price and the original is shown struck through.</p>
                </div>
                <button onClick={loadPricing} className="px-3 py-1.5 bg-[#131A2B] hover:bg-[#1A2235] rounded-lg text-xs font-semibold text-[#8893A5] transition-colors">Refresh</button>
              </div>

              {pricingError && <div className="bg-red-900/40 border border-red-700 rounded-xl p-3 mb-4 text-sm text-[#FF8A90]">{pricingError}</div>}
              {pricingMsg && <div className="bg-green-900/30 border border-green-700/60 rounded-xl p-3 mb-4 text-sm text-green-300">{pricingMsg}</div>}

              {pricingLoading ? (
                <div className="text-center py-10 text-[#8893A5] text-sm">Loading pricing...</div>
              ) : (
                <div className="space-y-3">
                  {(['day', 'week', 'month'] as const).map((key) => {
                    const p = pricingPlans[key]
                    if (!p) return null
                    const effective = p.offer && p.offer > 0 ? p.offer : p.amount
                    return (
                      <div key={key} className="bg-[#131A2B] border border-[#1A2235] rounded-xl p-4 flex flex-col sm:flex-row sm:items-end gap-4">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-white">{p.label}</p>
                          <p className="text-[11px] text-[#8893A5]">{p.days} day{p.days === 1 ? '' : 's'} · Customer pays TZS {effective.toLocaleString()}</p>
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-semibold text-[#8893A5]">Price (TZS)</label>
                          <input type="number" min={1} value={p.amount}
                            onChange={(e) => updatePricing(key, 'amount', Number(e.target.value))}
                            className="w-32 bg-[#0D1220] border border-[#1A2235] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FFD400]" />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-semibold text-[#8893A5]">Offer price (TZS)</label>
                          <input type="number" min={1} value={p.offer ?? ''}
                            placeholder="No offer"
                            onChange={(e) => updatePricing(key, 'offer', e.target.value === '' ? null : Number(e.target.value))}
                            className="w-32 bg-[#0D1220] border border-[#1A2235] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FFD400] placeholder-[#6B7280]" />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="flex items-center gap-3 mt-5">
                <button onClick={handleSavePricing} disabled={pricingSaving}
                  className="px-5 py-2.5 bg-[#FFD400] hover:brightness-110 disabled:opacity-60 rounded-xl text-sm font-bold text-[#05070D] transition-all">
                  {pricingSaving ? 'Saving...' : 'Save Pricing & Offers'}
                </button>
                <button onClick={() => { if (confirm('Clear all offer prices?')) setPricingPlans((prev) => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, { ...v, offer: null }]))) }}
                  className="px-4 py-2.5 bg-[#131A2B] hover:bg-[#1A2235] rounded-xl text-sm font-semibold text-[#8893A5] transition-colors">
                  Clear Offers
                </button>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  )
}