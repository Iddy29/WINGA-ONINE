import { useState, useEffect, type FormEvent } from 'react'
import { BarChart3, Bell, Check, ChevronLeft, ChevronRight, Globe, KeyRound, LayoutDashboard, LogOut, Menu, Pencil, Plus, Radio, RefreshCw, Search, Settings, Tag, Tv2, User, Users, X } from 'lucide-react'
import type { Channel } from '../lib/types'
import { CATEGORIES, LINK_TYPES } from '../lib/types'
import { getChannels, addChannel, updateChannel, deleteChannel } from '../lib/api'
import { fetchClverChannels, clverToChannel, getClverKey, setClverKey, CLVER_BASE } from '../lib/clver'
import type { ClverCatalog, ClverChannel } from '../lib/clver'
import { fetchAdminAccounts, adminActivateSubscription, adminDeactivateSubscription, adminSetUserBanned, adminCreateUser, fetchAdminPlans, saveAdminPlans } from '../lib/account'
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
  const [activeTab, setActiveTab] = useState<'dashboard' | 'channels' | 'api' | 'accounts' | 'pricing' | 'settings' | 'reports'>('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(typeof window !== 'undefined' && window.innerWidth > 1024)
  const [pricingPlans, setPricingPlans] = useState<Record<string, PlanSetting>>({})
  const [pricingLoading, setPricingLoading] = useState(false)
  const [pricingSaving, setPricingSaving] = useState(false)
  const [pricingMsg, setPricingMsg] = useState('')
  const [pricingError, setPricingError] = useState('')
  const [editingPlan, setEditingPlan] = useState<string | null>(null)
  const [planDraft, setPlanDraft] = useState<{ amount: number; offer: number | null }>({ amount: 0, offer: null })
  const [channelSource, setChannelSourceState] = useState<ChannelSource>(getChannelSource())
  const [accounts, setAccounts] = useState<AdminAccount[]>([])
  const [accountsLoading, setAccountsLoading] = useState(false)
  const [accountsError, setAccountsError] = useState('')
  const [accountsFilter, setAccountsFilter] = useState<'all' | 'paid' | 'active' | 'pending'>('all')
  const [accountsSearch, setAccountsSearch] = useState('')
  const [accountsPage, setAccountsPage] = useState(1)
  const [showAddAccount, setShowAddAccount] = useState(false)
  const [addingAccount, setAddingAccount] = useState(false)
  const [addAccountForm, setAddAccountForm] = useState({ email: '', name: '', password: '' })
  const [addAccountError, setAddAccountError] = useState('')
  const ACCOUNTS_PAGE_SIZE = 100
  const [accountStats, setAccountStats] = useState({ total: 0, paid: 0, active: 0 })
  const [activatingEmail, setActivatingEmail] = useState('')
  const [activationMsg, setActivationMsg] = useState('')
  const [activationError, setActivationError] = useState('')
  const [manualAccount, setManualAccount] = useState<AdminAccount | null>(null)
  const [manualPlan, setManualPlan] = useState<'day' | 'week' | 'month'>('week')
  const [manualPhone, setManualPhone] = useState('')
  const [manualNote, setManualNote] = useState('')
  const [manualError, setManualError] = useState('')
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
  }, [channelSource])

  useEffect(() => {
    if (activeTab === 'accounts') loadAccounts()
    if (activeTab === 'pricing') loadPricing()
  }, [activeTab])

  useEffect(() => {
    loadAccounts()
  }, [])

  useEffect(() => {
    setAccountsPage(1)
  }, [accountsFilter, accountsSearch])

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
      const plansToSave = { ...pricingPlans }
      if (editingPlan && plansToSave[editingPlan] && planDraft.amount >= 1) {
        const validOffer = planDraft.offer && planDraft.offer > 0 && planDraft.offer < planDraft.amount ? planDraft.offer : null
        plansToSave[editingPlan] = { ...plansToSave[editingPlan], amount: planDraft.amount, offer: validOffer }
      }
      const updated = await saveAdminPlans(getAdminPass(), plansToSave)
      setPricingPlans(updated)
      setEditingPlan(null)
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

  function startEditPlan(key: string) {
    const p = pricingPlans[key]
    if (!p) return
    setEditingPlan(key)
    setPlanDraft({ amount: p.amount, offer: p.offer ?? null })
  }

  function applyEditPlan(key: string) {
    if (!planDraft.amount || planDraft.amount < 1) return
    const validOffer = planDraft.offer && planDraft.offer > 0 && planDraft.offer < planDraft.amount ? planDraft.offer : null
    updatePricing(key, 'amount', planDraft.amount)
    updatePricing(key, 'offer', validOffer)
    setEditingPlan(null)
  }

  function clearOffers() {
    if (!confirm('Clear all offer prices?')) return
    setPricingPlans((prev) => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, { ...v, offer: null }])))
    setEditingPlan(null)
    setPricingMsg('Offers cleared — click Save Changes to apply')
    setTimeout(() => setPricingMsg(''), 3000)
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

  async function openManualVerify(account: AdminAccount) {
    const subPlan = account.subscription?.plan
    const defaultPlan = subPlan === 'day' || subPlan === 'week' || subPlan === 'month' ? subPlan : 'week'
    setManualPlan(defaultPlan)
    setManualPhone(account.subscription?.phone || '')
    setManualNote('')
    setManualError('')
    setActivationMsg('')
    setActivationError('')
    setManualAccount(account)
    try {
      setPricingPlans(await fetchAdminPlans(getAdminPass()))
    } catch {
      // pricing is optional in the manual verification dialog
    }
  }

  async function handleManualVerify(e: FormEvent) {
    e.preventDefault()
    if (!manualAccount) return
    const account = manualAccount
    const plan = manualPlan
    const subStatus = account.subscription?.status || ''
    const isPending = subStatus === 'PENDING_APPROVAL' || subStatus === 'PENDING'
    const verb = isPending ? 'Manually verify payment and activate' : account.subscription ? 'Manually add or extend' : 'Manually activate'
    if (!confirm(`${verb} ${PLAN_LABELS[plan]} for ${account.email}?`)) return
    setActivatingEmail(account.email)
    setManualError('')
    setActivationMsg('')
    setActivationError('')
    try {
      await adminActivateSubscription(getAdminPass(), account.email, plan, manualPhone.trim(), manualNote.trim())
      setActivationMsg(`${isPending ? 'Verified payment and activated' : 'Manually activated'} ${PLAN_LABELS[plan]} for ${account.email}`)
      setManualAccount(null)
      await loadAccounts()
    } catch (err) {
      setManualError(err instanceof Error ? err.message : String(err))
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

  async function handleAddAccount(e: FormEvent) {
    e.preventDefault()
    const email = addAccountForm.email.trim().toLowerCase()
    const password = addAccountForm.password
    const name = addAccountForm.name.trim()
    if (!email || !password) {
      setAddAccountError('Email and password are required')
      return
    }
    setAddingAccount(true)
    setAddAccountError('')
    setActivationMsg('')
    setActivationError('')
    try {
      await adminCreateUser(getAdminPass(), email, password, name)
      setActivationMsg(`Created account ${email}`)
      setShowAddAccount(false)
      setAddAccountForm({ email: '', name: '', password: '' })
      await loadAccounts()
    } catch (err) {
      setAddAccountError(err instanceof Error ? err.message : String(err))
    } finally {
      setAddingAccount(false)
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

  async function loadApiChannels() {
    const key = apiKey.trim()
    setApiLoading(true)
    setApiError('')
    setApiMsg('')
    try {
      if (key) setClverKey(key)
      const catalog = await fetchClverChannels(key || undefined)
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
  const accountFilterCounts = {
    all: accounts.length,
    paid: accounts.filter((a) => !!a.subscription).length,
    active: accounts.filter((a) => a.active).length,
    pending: accounts.filter((a) => {
      const status = a.subscription?.status || ''
      return status === 'PENDING_APPROVAL' || status === 'PENDING'
    }).length,
  }
  const filteredAccounts = accounts.filter((account) => {
    const q = accountsSearch.trim().toLowerCase()
    const matchesSearch = !q
      || account.email.toLowerCase().includes(q)
      || (account.name || '').toLowerCase().includes(q)
      || (account.subscription?.phone || '').toLowerCase().includes(q)
      || (account.subscription?.orderId || '').toLowerCase().includes(q)
    if (!matchesSearch) return false
    if (accountsFilter === 'paid') return !!account.subscription
    if (accountsFilter === 'active') return account.active
    if (accountsFilter === 'pending') {
      const status = account.subscription?.status || ''
      return status === 'PENDING_APPROVAL' || status === 'PENDING'
    }
    return true
  })
  const accountsTotalPages = Math.max(1, Math.ceil(filteredAccounts.length / ACCOUNTS_PAGE_SIZE))
  const accountsSafePage = Math.min(accountsPage, accountsTotalPages)
  const pagedAccounts = filteredAccounts.slice((accountsSafePage - 1) * ACCOUNTS_PAGE_SIZE, accountsSafePage * ACCOUNTS_PAGE_SIZE)
  const accountsRangeStart = filteredAccounts.length === 0 ? 0 : (accountsSafePage - 1) * ACCOUNTS_PAGE_SIZE + 1
  const accountsRangeEnd = Math.min(accountsSafePage * ACCOUNTS_PAGE_SIZE, filteredAccounts.length)

  return (
    <div className="admin-layout">
      <aside className={`admin-sidebar${sidebarOpen ? ' open' : ''}`}>
        <div className="admin-logo">
          <span className="admin-logo-icon"><Tv2 size={24} /></span>
          <div className="admin-logo-text">
            <span className="admin-logo-name">KITONGA<span>TV</span></span>
            <span className="admin-logo-sub">Admin Panel</span>
          </div>
        </div>
        <nav className="admin-nav">
          {([
            { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'channels', label: 'Channel Manager', icon: Tv2 },
            { id: 'api', label: 'API Channels', icon: Globe },
            { id: 'accounts', label: 'Users & Packages', icon: Users },
            { id: 'pricing', label: 'Pricing & Offers', icon: Tag },
            { id: 'settings', label: 'Settings', icon: Settings },
            { id: 'reports', label: 'Reports', icon: BarChart3 },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => { setActiveTab(id); if (window.innerWidth <= 1024) setSidebarOpen(false) }} className={`admin-nav-item${activeTab === id ? ' active' : ''}`}>
              <Icon size={21} /> <span>{label}</span>
            </button>
          ))}
          <button onClick={onLogout} className="admin-nav-item admin-nav-logout"><LogOut size={21} /> <span>Logout</span></button>
        </nav>
        <div className="admin-status-card">
          <span className="admin-status-dot" />
          <div>
            <p className="admin-status-count">{channels.length} channels</p>
            <p className="admin-status-text">System online</p>
          </div>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <button className="admin-toggle" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle navigation"><Menu size={24} /></button>
          <h1 className="admin-page-title">
            {({ dashboard: 'Dashboard', channels: 'Channel Manager', api: 'API Channels', accounts: 'Users & Packages', pricing: 'Pricing & Offers', settings: 'Settings', reports: 'Reports' } as Record<string, string>)[activeTab]}
          </h1>
          <div className="admin-topbar-actions">
            <button className="admin-bell" aria-label="Notifications"><Bell size={22} /><span className="admin-bell-dot" /></button>
            <div className="admin-avatar"><User size={20} /></div>
          </div>
        </header>

        <main className="admin-content">
          {accountsError && activeTab !== 'accounts' && (
            <div className="bg-[#FF4D65]/10 border border-[#FF4D65]/40 rounded-[10px] p-3 mb-5 text-sm text-[#FF4D65]">{accountsError}</div>
          )}
          {activeTab === 'dashboard' && (
            <>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <div className="rounded-2xl border border-[#273456] bg-[#111A35] px-5 py-5 flex items-center justify-between">
                  <div>
                    <div className="text-[12px] font-medium text-[#A7B1CC]">Registered Accounts</div>
                    <div className="mt-1 text-[30px] font-bold text-white leading-none">{accountStats.total}</div>
                  </div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16213F] text-[#A7B1CC]"><Users size={20} /></span>
                </div>
                <div className="rounded-2xl border border-[#273456] bg-[#111A35] px-5 py-5 flex items-center justify-between">
                  <div>
                    <div className="text-[12px] font-medium text-[#A7B1CC]">Paid Accounts</div>
                    <div className="mt-1 text-[30px] font-bold text-[#FFD21F] leading-none">{accountStats.paid}</div>
                  </div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFD21F]/10 text-[#FFD21F]"><Tag size={20} /></span>
                </div>
                <div className="rounded-2xl border border-[#273456] bg-[#111A35] px-5 py-5 flex items-center justify-between">
                  <div>
                    <div className="text-[12px] font-medium text-[#A7B1CC]">Active Subscriptions</div>
                    <div className="mt-1 text-[30px] font-bold text-[#10D994] leading-none">{accountStats.active}</div>
                  </div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#10D994]/10 text-[#10D994]"><KeyRound size={20} /></span>
                </div>
                <div className="rounded-2xl border border-[#273456] bg-[#111A35] px-5 py-5 flex items-center justify-between">
                  <div>
                    <div className="text-[12px] font-medium text-[#A7B1CC]">Channels</div>
                    <div className="mt-1 text-[30px] font-bold text-[#287BFF] leading-none">{channels.length}</div>
                  </div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#287BFF]/10 text-[#287BFF]"><Tv2 size={20} /></span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 mb-6 rounded-2xl border border-[#273456] bg-[#111A35] p-4">
                <span className="inline-flex items-center gap-1.5 px-1 text-xs font-semibold text-[#A7B1CC]"><Radio size={14} /> Channel source</span>
                <div className="flex gap-1 rounded-xl bg-[#070B18] p-1">
                  <button
                    onClick={() => { setChannelSource('api'); setChannelSourceState('api') }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${channelSource === 'api' ? 'bg-[#713BFF] text-white' : 'text-[#A7B1CC] hover:text-white'}`}
                  >
                    API (priority)
                  </button>
                  <button
                    onClick={() => { setChannelSource('cdn'); setChannelSourceState('cdn') }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${channelSource === 'cdn' ? 'bg-[#713BFF] text-white' : 'text-[#A7B1CC] hover:text-white'}`}
                  >
                    CDN token (fallback)
                  </button>
                </div>
                <span className="ml-auto text-[11px] text-[#75819E]">
                  {channelSource === 'api' ? 'API channels load first' : 'CDN-token channels are used'}
                </span>
              </div>

              <div className="rounded-2xl border border-[#273456] bg-[#111A35] p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-[17px] font-semibold text-white">Recent Accounts</h2>
                  <button onClick={() => setActiveTab('accounts')} className="text-[13px] font-semibold text-[#713BFF] hover:text-[#875CFF]">View all</button>
                </div>
                {accounts.length === 0 ? (
                  <p className="text-sm text-[#75819E] py-6 text-center">No registered accounts yet.</p>
                ) : (
                  <div className="divide-y divide-[#273456]">
                    {accounts.slice(0, 6).map((account) => (
                      <div key={account.uid} className="flex items-center gap-3 py-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#16213F] text-[#A7B1CC]"><User size={16} /></div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-white truncate">{account.email}</p>
                          <p className="text-[12px] text-[#75819E]">{account.name || '—'}</p>
                        </div>
                        {account.banned ? (
                          <span className="text-[11px] font-semibold px-2 py-1 rounded bg-[#FF4D65]/15 text-[#FF4D65]">Banned</span>
                        ) : account.active ? (
                          <span className="text-[11px] font-semibold px-2 py-1 rounded bg-[#10D994]/15 text-[#10D994]">Active</span>
                        ) : account.subscription ? (
                          <span className="text-[11px] font-semibold px-2 py-1 rounded bg-[#FFAA35]/15 text-[#FFAA35]">Pending</span>
                        ) : (
                          <span className="text-[11px] font-semibold px-2 py-1 rounded bg-[#16213F] text-[#75819E]">Free</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'reports' && (
            <div className="rounded-2xl border border-[#273456] bg-[#111A35] p-6">
              <h2 className="text-[17px] font-semibold text-white mb-5">Reports</h2>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-5">
                <div className="rounded-xl border border-[#273456] bg-[#16213F] p-4">
                  <div className="text-[12px] text-[#A7B1CC]">Registered</div>
                  <div className="mt-1 text-2xl font-bold text-white">{accountStats.total}</div>
                </div>
                <div className="rounded-xl border border-[#273456] bg-[#16213F] p-4">
                  <div className="text-[12px] text-[#A7B1CC]">Paid</div>
                  <div className="mt-1 text-2xl font-bold text-[#FFD21F]">{accountStats.paid}</div>
                </div>
                <div className="rounded-xl border border-[#273456] bg-[#16213F] p-4">
                  <div className="text-[12px] text-[#A7B1CC]">Active</div>
                  <div className="mt-1 text-2xl font-bold text-[#10D994]">{accountStats.active}</div>
                </div>
                <div className="rounded-xl border border-[#273456] bg-[#16213F] p-4">
                  <div className="text-[12px] text-[#A7B1CC]">Banned</div>
                  <div className="mt-1 text-2xl font-bold text-[#FF4D65]">{accounts.filter((a) => a.banned).length}</div>
                </div>
              </div>
              <p className="mt-5 text-[13px] text-[#75819E]">Use the Accounts section to export detailed subscription data.</p>
            </div>
          )}

          {activeTab === 'settings' && (
          <>
            <div className="bg-[#111A35] border border-[#273456] rounded-2xl p-6 mb-6">
              <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
                Stream Security
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div className="bg-[#16213F] rounded-xl p-3">
                  <div className="text-xs text-[#A7B1CC] mb-1">CDN Token</div>
                  <div className="text-lg font-bold text-[#10D994]">Server-managed</div>
                </div>
                <div className="bg-[#16213F] rounded-xl p-3">
                  <div className="text-xs text-[#A7B1CC] mb-1">Channel API Key</div>
                  <div className="text-sm text-white font-semibold">Hidden on server</div>
                </div>
                <div className="bg-[#16213F] rounded-xl p-3">
                  <div className="text-xs text-[#A7B1CC] mb-1">Stream Proxy</div>
                  <div className="text-sm text-white font-semibold">Login + paid access checked</div>
                </div>
              </div>
              <p className="mt-4 text-xs text-[#A7B1CC]">CDN tokens and channel API keys are stored only on the server and are never sent to the browser. Streams are only delivered to signed-in accounts, and paid channels require an active subscription.</p>
            </div>
          </>
        )}

        {activeTab === 'channels' && (
          <>
            <div className="bg-[#111A35] border border-[#273456] rounded-2xl p-6 mb-8">
              <h2 className="text-lg font-bold mb-4">{editing ? `Edit: ${editing.name}` : 'Add New Channel'}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#A7B1CC] mb-1">Name</label>
                  <input type="text" value={form.name} onChange={(e) => updateField('name', e.target.value)}
                    className="w-full bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#A7B1CC] mb-1">Stream URL</label>
                  <input type="text" value={form.streamUrl}
                    onChange={(e) => {
                      const value = e.target.value
                      updateField('streamUrl', value)
                      if (/\.m3u8(\?|$)/i.test(value)) updateField('linkType', 'M3U8')
                      else if (/\.mpd(\?|$)/i.test(value)) updateField('linkType', 'DASH')
                    }}
                    placeholder="https://example.com/live/playlist.m3u8"
                    className="w-full bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
                  <p className="text-[11px] text-[#A7B1CC] mt-1">Supports .m3u8 (HLS). Use an H.264 link — HEVC/H.265 won't play in most browsers.</p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#A7B1CC] mb-1">Icon URL</label>
                  <input type="text" value={form.iconUrl} onChange={(e) => updateField('iconUrl', e.target.value)}
                    className="w-full bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#A7B1CC] mb-1">Category</label>
                  <select value={form.category} onChange={(e) => updateField('category', e.target.value)}
                    className="w-full bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50">
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#A7B1CC] mb-1">Link Type</label>
                  <select value={form.linkType} onChange={(e) => updateField('linkType', e.target.value as Channel['linkType'])}
                    className="w-full bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50">
                    {LINK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#A7B1CC] mb-1">Order</label>
                  <input type="number" value={form.order} onChange={(e) => updateField('order', parseInt(e.target.value) || 0)}
                    className="w-full bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
                </div>
                {form.linkType === 'DRM' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#A7B1CC] mb-1">DRM Key ID (kid)</label>
                      <input type="text" value={form.drmKid} onChange={(e) => updateField('drmKid', e.target.value)}
                        className="w-full bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-red-500/50" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#A7B1CC] mb-1">DRM Key</label>
                      <input type="text" value={form.drmKey} onChange={(e) => updateField('drmKey', e.target.value)}
                        className="w-full bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-red-500/50" />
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
                  className="px-4 py-2 bg-[#713BFF] hover:bg-[#875CFF] rounded-lg text-sm font-semibold transition-colors">
                  {editing ? 'Update Channel' : 'Add Channel'}
                </button>
                {editing && (
                  <button onClick={cancelEdit}
                    className="px-4 py-2 bg-[#273456] hover:bg-[#33406A] rounded-lg text-sm transition-colors">
                    Cancel
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="text-center py-10 text-[#A7B1CC]">Loading channels...</div>
            ) : (
              <div className="space-y-2">
                {channels.map((ch) => (
                  <div key={ch.id} className="bg-[#111A35] border border-[#273456] rounded-xl p-4 flex items-center gap-4">
                    <div className="w-16 h-10 bg-[#16213F] rounded-lg overflow-hidden flex-shrink-0">
                      {ch.iconUrl ? (
                        <img src={ch.iconUrl} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#75819E] text-lg">📺</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold truncate">{ch.name}</p>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${ch.linkType === 'DRM' ? 'bg-yellow-600/30 text-[#713BFF]' : ch.linkType === 'DASH' ? 'bg-blue-600/30 text-blue-400' : 'bg-[#10D994]/30 text-[#10D994]'}`}>
                          {ch.linkType}
                        </span>
                        {ch.requiresPayment && <span className="text-[10px] font-bold bg-[#713BFF]/30 text-[#FF4D65] px-1.5 py-0.5 rounded">PAID</span>}
                        {!ch.isActive && <span className="text-[10px] font-bold bg-[#33406A]/30 text-[#A7B1CC] px-1.5 py-0.5 rounded">INACTIVE</span>}
                        {ch.hidden && <span className="text-[10px] font-bold bg-purple-600/30 text-purple-400 px-1.5 py-0.5 rounded">HIDDEN</span>}
                        {ch.nativeHls && <span className="text-[10px] font-bold bg-cyan-600/30 text-cyan-300 px-1.5 py-0.5 rounded">NATIVE</span>}
                      </div>
                      <p className="text-[11px] text-[#A7B1CC] mt-0.5 truncate">{ch.streamUrl}</p>
                      <p className="text-[10px] text-[#75819E] mt-0.5">{ch.category} · Order: {ch.order}</p>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      {ch.id?.startsWith('clver_') ? (
                        <span className="px-2 py-1.5 text-[10px] font-semibold text-[#A7B1CC]">API channel</span>
                      ) : (
                        <>
                          <button onClick={() => startEdit(ch)}
                            className="px-3 py-1.5 bg-[#16213F] hover:bg-[#273456] rounded-lg text-xs transition-colors">
                            Edit
                          </button>
                          <button onClick={() => handleDelete(ch.id!)}
                            className="px-3 py-1.5 bg-red-900/30 hover:bg-red-900/50 text-[#FF4D65] rounded-lg text-xs transition-colors">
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
            <div className="bg-[#111A35] border border-[#273456] rounded-2xl p-6 mb-6">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <div className={`w-2.5 h-2.5 rounded-full ${apiCatalog ? 'bg-green-500' : 'bg-[#33406A]'}`} />
                    API Source
                  </h2>
                  <p className="text-xs text-[#A7B1CC] mt-1">
                    Fetch the live channel catalog from <span className="font-mono text-[#A7B1CC]">{CLVER_BASE}</span>.
                    If the API returns OK, its channels are listed below.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-start">
                <input
                  type="text"
                  value={apiKey}
                  onChange={(e) => setApiKeyState(e.target.value)}
                  placeholder="API key (optional — server key used automatically)"
                  className="flex-1 bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-red-500/50 placeholder-[#75819E]"
                />
                <button
                  onClick={loadApiChannels}
                  disabled={apiLoading}
                  className="px-4 py-2 bg-[#713BFF] hover:bg-[#875CFF] disabled:opacity-60 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  {apiLoading ? 'Connecting...' : 'Load API Channels'}
                </button>

              </div>

              {apiError && (
                <div className="mt-4 bg-red-900/40 border border-red-700 rounded-xl p-3 text-sm text-[#FF4D65]">
                  {apiError}
                </div>
              )}
              {apiMsg && !apiError && (
                <div className="mt-4 bg-green-900/30 border border-green-700/60 rounded-xl p-3 text-sm text-green-300">
                  {apiMsg}
                </div>
              )}

              {apiCatalog && (
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#A7B1CC]">
                  <span className="bg-[#16213F] rounded-lg px-2.5 py-1.5">
                    Developer: <span className="text-white font-semibold">{apiCatalog.developer?.name || 'unknown'}</span>
                  </span>
                  <span className={`rounded-lg px-2.5 py-1.5 ${apiCatalog.developer?.status === 'active' ? 'bg-[#10D994]/20 text-[#10D994]' : 'bg-yellow-600/20 text-[#713BFF]'}`}>
                    {apiCatalog.developer?.status || 'unknown'}
                  </span>
                  <span className="bg-[#16213F] rounded-lg px-2.5 py-1.5">
                    Total: <span className="text-white font-semibold">{apiCatalog.total}</span>
                  </span>
                </div>
              )}
            </div>

            {apiCatalog && (
              <div className="bg-[#111A35] border border-[#273456] rounded-2xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
                  <div className="flex-1">
                    <h2 className="text-lg font-bold">API Channels</h2>
                    <p className="text-xs text-[#A7B1CC] mt-0.5">{filteredApiChannels.length} of {apiChannels.length} shown</p>
                  </div>
                  <input
                    type="text"
                    value={apiSearch}
                    onChange={(e) => setApiSearch(e.target.value)}
                    placeholder="Search API channels..."
                    className="bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50 placeholder-[#75819E]"
                  />
                  <select
                    value={apiCategory}
                    onChange={(e) => setApiCategory(e.target.value)}
                    className="bg-[#16213F] border border-[#273456] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50"
                  >
                    {apiCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <button
                    onClick={importAllApiChannels}
                    className="px-4 py-2 bg-[#713BFF] hover:bg-[#875CFF] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Add All ({filteredApiChannels.length})
                  </button>
                </div>

                {filteredApiChannels.length === 0 ? (
                  <div className="text-center py-10 text-[#A7B1CC] text-sm">No API channels match your filter.</div>
                ) : (
                  <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
                    {filteredApiChannels.map((ch) => (
                      <div key={ch.id} className="bg-[#16213F]/60 border border-[#273456] rounded-xl p-3 flex items-center gap-3">
                        <div className="w-14 h-9 bg-[#16213F] rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center">
                          {ch.logo ? (
                            <img src={ch.logo} alt="" className="w-full h-full object-contain" onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden' }} />
                          ) : (
                            <span className="text-[#75819E] text-lg">📺</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold truncate">{ch.name}</p>
                            <span className="text-[10px] font-bold bg-[#273456]/60 text-[#F8FAFF] px-1.5 py-0.5 rounded">
                              {ch.category}
                            </span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${ch.type === 'dash' ? 'bg-blue-600/30 text-blue-400' : 'bg-[#10D994]/30 text-[#10D994]'}`}>
                              {(ch.type || 'hls').toUpperCase()}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#A7B1CC] mt-0.5 truncate">{ch.description || ch.stream_endpoint}</p>
                        </div>
                        <button
                          onClick={() => importApiChannel(ch)}
                          className="px-3 py-1.5 bg-[#713BFF] hover:bg-[#875CFF] rounded-lg text-xs font-semibold transition-colors flex-shrink-0"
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
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
              <div>
                <h2 className="text-[26px] font-bold text-white leading-tight">Users &amp; Packages</h2>
                <p className="text-[13px] text-[#A7B1CC] mt-1">View every registered user, their package status and account access. Payments verify automatically first; manual verification and adding packages is the admin-only second option.</p>
              </div>
              <button
                onClick={() => { setAddAccountError(''); setShowAddAccount(true) }}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[10px] bg-[#713BFF] hover:bg-[#875CFF] text-white text-sm font-semibold transition-colors"
              >
                <Plus size={18} /> Add Account
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-5">
              <div className="bg-[#111A35] border border-[#273456] rounded-[14px] px-5 py-4 flex items-center justify-between">
                <div>
                  <div className="text-[12px] font-medium text-[#A7B1CC]">Registered Accounts</div>
                  <div className="mt-1 text-[30px] font-bold text-white leading-none">{accountStats.total}</div>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#16213F] text-[#A7B1CC]"><Users size={18} /></span>
              </div>
              <div className="bg-[#111A35] border border-[#273456] rounded-[14px] px-5 py-4 flex items-center justify-between">
                <div>
                  <div className="text-[12px] font-medium text-[#A7B1CC]">Paid Accounts</div>
                  <div className="mt-1 text-[30px] font-bold text-[#713BFF] leading-none">{accountStats.paid}</div>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#713BFF]/10 text-[#713BFF]"><Tag size={18} /></span>
              </div>
              <div className="bg-[#111A35] border border-[#273456] rounded-[14px] px-5 py-4 flex items-center justify-between">
                <div>
                  <div className="text-[12px] font-medium text-[#A7B1CC]">Active Subscriptions</div>
                  <div className="mt-1 text-[30px] font-bold text-[#10D994] leading-none">{accountStats.active}</div>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#10D994]/10 text-[#10D994]"><KeyRound size={18} /></span>
              </div>
            </div>

            <div className="bg-[#111A35] border border-[#273456] rounded-[14px] p-5 sm:p-6">
              <div className="flex flex-col xl:flex-row xl:items-center gap-3 mb-4">
                <div className="flex-1 min-w-0">
                  <h3 className="text-[17px] font-semibold text-white">Accounts &amp; Subscriptions</h3>
                  <p className="text-xs text-[#A7B1CC] mt-0.5">All {accounts.length} registered user{accounts.length === 1 ? '' : 's'} and their payment plans. Online payments are verified automatically; use manual verification only when a customer paid but was not auto-confirmed or when the admin adds a package. The admin account is not listed.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex gap-1 rounded-[10px] bg-[#070B18] p-1">
                    {(['all', 'paid', 'active', 'pending'] as const).map((filter) => (
                      <button
                        key={filter}
                        onClick={() => setAccountsFilter(filter)}
                        className={`px-4 h-11 rounded-[10px] text-[13px] font-semibold capitalize transition-colors ${accountsFilter === filter ? 'bg-[#713BFF] text-white' : 'text-[#A7B1CC] hover:text-white'}`}
                      >
                        {filter} ({accountFilterCounts[filter]})
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#75819E] pointer-events-none" />
                    <input
                      value={accountsSearch}
                      onChange={(e) => setAccountsSearch(e.target.value)}
                      placeholder="Search accounts..."
                      className="h-11 w-full sm:w-56 bg-[#182340] border border-[#273456] rounded-[10px] pl-9 pr-3 text-sm text-[#F8FAFF] placeholder-[#75819E] focus:outline-none focus:border-[#713BFF]"
                    />
                  </div>
                  <button onClick={loadAccounts} className="inline-flex items-center gap-2 h-11 px-4 bg-[#16213F] hover:bg-[#273456] border border-[#273456] rounded-[10px] text-[13px] font-semibold text-[#A7B1CC] hover:text-white transition-colors">
                    <RefreshCw size={15} className={accountsLoading ? 'animate-spin' : ''} /> Refresh
                  </button>
                </div>
              </div>

              {accountsError && (
                <div className="bg-[#FF4D65]/10 border border-[#FF4D65]/40 rounded-[10px] p-3 mb-4 text-sm text-[#FF4D65]">{accountsError}</div>
              )}
              {activationMsg && (
                <div className="bg-[#10D994]/10 border border-[#10D994]/30 rounded-[10px] p-3 mb-4 text-sm text-[#10D994]">{activationMsg}</div>
              )}
              {activationError && (
                <div className="bg-[#FF4D65]/10 border border-[#FF4D65]/40 rounded-[10px] p-3 mb-4 text-sm text-[#FF4D65]">{activationError}</div>
              )}

              {accountsLoading ? (
                <div className="text-center py-10 text-[#A7B1CC] text-sm">Loading accounts...</div>
              ) : filteredAccounts.length === 0 ? (
                <div className="text-center py-10 text-[#A7B1CC] text-sm">{accountsSearch.trim() ? 'No accounts match your search.' : 'No accounts to show.'}</div>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-[12px] border border-[#273456]">
                    <table className="w-full min-w-[1120px] border-collapse text-left">
                      <thead>
                        <tr className="bg-[#16213F] text-[12px] uppercase tracking-wide text-[#75819E]">
                          <th className="px-4 py-3 font-semibold">Customer</th>
                          <th className="px-4 py-3 font-semibold">Subscription</th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                          <th className="px-4 py-3 font-semibold">Joined</th>
                          <th className="px-4 py-3 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedAccounts.map((account) => {
                          const subStatus = account.subscription?.status || ''
                          const isPending = subStatus === 'PENDING_APPROVAL' || subStatus === 'PENDING'
                          const statusBadge = account.banned
                            ? { label: 'Suspended', cls: 'bg-[#FF4D65]/15 text-[#FF4D65] border-[#FF4D65]/30' }
                            : account.active
                              ? { label: 'Active', cls: 'bg-[#10D994]/15 text-[#10D994] border-[#10D994]/30' }
                              : isPending
                                ? { label: 'Pending', cls: 'bg-[#FFAA35]/15 text-[#FFAA35] border-[#FFAA35]/30' }
                                : account.subscription
                                  ? { label: 'Suspended', cls: 'bg-[#FF4D65]/15 text-[#FF4D65] border-[#FF4D65]/30' }
                                  : { label: 'No Subscription', cls: 'bg-[#16213F] text-[#A7B1CC] border-[#273456]' }
                          return (
                            <tr key={account.uid} className="border-t border-[#273456] hover:bg-[#16213F]/50 transition-colors align-top">
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#16213F] border border-[#273456] text-[#A7B1CC] shrink-0"><User size={14} /></span>
                                  <div className="min-w-0">
                                    <p className="text-[14px] font-semibold text-white truncate max-w-[200px]" title={account.email}>{account.email}</p>
                                    <p className="text-[13px] text-[#A7B1CC] truncate max-w-[200px]">{account.name || '—'}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3.5">
                                {account.subscription ? (
                                  <div className="space-y-0.5">
                                    <p className="text-[14px] font-semibold text-white">
                                      {PLAN_LABELS[account.subscription.plan] || account.subscription.plan}
                                      <span className="text-[#A7B1CC] font-normal"> · TZS {account.subscription.amount.toLocaleString()}</span>
                                    </p>
                                    <p className="text-[13px] text-[#A7B1CC]">{account.subscription.phone || 'No phone'}</p>
                                    <p className="text-[13px] text-[#A7B1CC]">
                                      {isPending
                                        ? 'Awaiting admin approval'
                                        : account.active
                                          ? `Expires ${new Date(account.subscription.expiresAt).toLocaleDateString()}`
                                          : `Expired ${new Date(account.subscription.expiresAt).toLocaleDateString()}`}
                                    </p>
                                    <p className="text-[13px] font-mono text-[#75819E] truncate max-w-[180px]" title={account.subscription.orderId}>{account.subscription.orderId}</p>
                                    {account.subscription.manual && (
                                      <p className="text-[12px] text-[#FFAA35] max-w-[220px] truncate" title={account.subscription.note || 'Verified manually by admin'}>
                                        Manual verification{account.subscription.note ? `: ${account.subscription.note}` : ''}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[13px] text-[#75819E]">No subscription</span>
                                )}
                              </td>
                              <td className="px-4 py-3.5">
                                <span className={`inline-flex items-center text-[12px] font-semibold px-2.5 py-1 rounded-md border whitespace-nowrap ${statusBadge.cls}`}>{statusBadge.label}</span>
                              </td>
                              <td className="px-4 py-3.5 text-[13px] text-[#A7B1CC] whitespace-nowrap">{new Date(account.createdAt).toLocaleDateString()}</td>
                              <td className="px-4 py-3.5">
                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => openManualVerify(account)}
                                    disabled={activatingEmail === account.email}
                                    title="Admin manual verification / add package (secondary option)"
                                    className="h-11 px-3.5 bg-[#10D994] hover:brightness-110 disabled:opacity-60 rounded-[10px] text-[13px] font-semibold text-[#070B18] whitespace-nowrap transition-all"
                                  >
                                    {activatingEmail === account.email ? 'Working...' : isPending ? 'Verify Payment' : account.subscription ? 'Add / Extend Package' : 'Add Package'}
                                  </button>
                                  {account.subscription && (
                                    <button
                                      onClick={() => handleDeactivate(account.email)}
                                      disabled={activatingEmail === account.email}
                                      className="h-11 px-3.5 bg-[#FF4D65]/12 hover:bg-[#FF4D65]/20 border border-[#FF4D65]/30 disabled:opacity-60 text-[#FF4D65] rounded-[10px] text-[13px] font-semibold whitespace-nowrap transition-colors"
                                    >
                                      Deactivate
                                    </button>
                                  )}
                                  <button
                                    onClick={() => handleBan(account.email, !account.banned)}
                                    disabled={banningEmail === account.email}
                                    className={`h-11 px-3.5 rounded-[10px] text-[13px] font-semibold whitespace-nowrap transition-colors disabled:opacity-60 border ${
                                      account.banned
                                        ? 'bg-[#10D994]/12 hover:bg-[#10D994]/20 border-[#10D994]/30 text-[#10D994]'
                                        : 'bg-[#16213F] hover:bg-[#273456] border-[#273456] text-[#A7B1CC] hover:text-[#FF4D65]'
                                    }`}
                                  >
                                    {banningEmail === account.email ? 'Working...' : account.banned ? 'Unban User' : 'Ban User'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4">
                    <p className="text-xs text-[#A7B1CC]">Showing {accountsRangeStart}–{accountsRangeEnd} of {filteredAccounts.length}</p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setAccountsPage(Math.max(1, accountsSafePage - 1))}
                        disabled={accountsSafePage <= 1}
                        className="inline-flex items-center gap-1 h-11 px-4 bg-[#16213F] hover:bg-[#273456] border border-[#273456] disabled:opacity-40 rounded-[10px] text-[13px] font-semibold text-[#A7B1CC] transition-colors"
                      >
                        <ChevronLeft size={15} /> Prev
                      </button>
                      <span className="text-xs text-[#A7B1CC] px-2">Page {accountsSafePage} of {accountsTotalPages}</span>
                      <button
                        onClick={() => setAccountsPage(Math.min(accountsTotalPages, accountsSafePage + 1))}
                        disabled={accountsSafePage >= accountsTotalPages}
                        className="inline-flex items-center gap-1 h-11 px-4 bg-[#16213F] hover:bg-[#273456] border border-[#273456] disabled:opacity-40 rounded-[10px] text-[13px] font-semibold text-[#A7B1CC] transition-colors"
                      >
                        Next <ChevronRight size={15} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {showAddAccount && (
              <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4" onClick={() => { if (!addingAccount) setShowAddAccount(false) }}>
                <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#273456] bg-[#111A35] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-start justify-between gap-3 mb-5">
                    <div>
                      <h3 className="text-[18px] font-bold text-white">Add Account</h3>
                      <p className="text-xs text-[#A7B1CC] mt-1">Create a new customer login for KITONGA TV.</p>
                    </div>
                    <button onClick={() => setShowAddAccount(false)} disabled={addingAccount} className="text-[#A7B1CC] hover:text-white p-1" aria-label="Close"><X size={20} /></button>
                  </div>
                  <form onSubmit={handleAddAccount} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#A7B1CC]">Email</label>
                      <input
                        type="email"
                        required
                        autoFocus
                        value={addAccountForm.email}
                        onChange={(e) => setAddAccountForm((prev) => ({ ...prev, email: e.target.value }))}
                        placeholder="customer@example.com"
                        className="w-full h-11 bg-[#182340] border border-[#273456] rounded-[10px] px-3.5 text-sm text-[#F8FAFF] placeholder-[#75819E] focus:outline-none focus:border-[#713BFF]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#A7B1CC]">Full name</label>
                      <input
                        type="text"
                        value={addAccountForm.name}
                        onChange={(e) => setAddAccountForm((prev) => ({ ...prev, name: e.target.value }))}
                        placeholder="Optional"
                        className="w-full h-11 bg-[#182340] border border-[#273456] rounded-[10px] px-3.5 text-sm text-[#F8FAFF] placeholder-[#75819E] focus:outline-none focus:border-[#713BFF]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#A7B1CC]">Password</label>
                      <input
                        type="text"
                        required
                        value={addAccountForm.password}
                        onChange={(e) => setAddAccountForm((prev) => ({ ...prev, password: e.target.value }))}
                        placeholder="Set a password"
                        className="w-full h-11 bg-[#182340] border border-[#273456] rounded-[10px] px-3.5 text-sm text-[#F8FAFF] placeholder-[#75819E] focus:outline-none focus:border-[#713BFF]"
                      />
                    </div>
                    {addAccountError && (
                      <div className="bg-[#FF4D65]/10 border border-[#FF4D65]/40 rounded-[10px] p-3 text-xs text-[#FF4D65]">{addAccountError}</div>
                    )}
                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button type="button" onClick={() => setShowAddAccount(false)} disabled={addingAccount}
                        className="h-11 px-4 rounded-[10px] bg-[#16213F] hover:bg-[#273456] text-sm font-semibold text-[#A7B1CC] transition-colors">
                        Cancel
                      </button>
                      <button type="submit" disabled={addingAccount}
                        className="h-11 px-5 rounded-[10px] bg-[#713BFF] hover:bg-[#875CFF] disabled:opacity-60 text-sm font-semibold text-white transition-colors">
                        {addingAccount ? 'Creating...' : 'Create Account'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {manualAccount && (
              <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4" onClick={() => { if (!activatingEmail) setManualAccount(null) }}>
                <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#273456] bg-[#111A35] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                  {(() => {
                    const sub = manualAccount.subscription
                    const pending = sub?.status === 'PENDING_APPROVAL' || sub?.status === 'PENDING'
                    return (
                      <>
                        <div className="flex items-start justify-between gap-3 mb-5">
                          <div>
                            <h3 className="text-[18px] font-bold text-white">{pending ? 'Verify Pending Payment' : 'Add Package (Admin Manual)'}</h3>
                            <p className="text-xs text-[#A7B1CC] mt-1">
                              {pending
                                ? 'Secondary option: confirm this payment only after checking the details below. Automatic verification is always tried first.'
                                : 'Secondary option: manually verify and add or extend a package for this registered user.'}
                            </p>
                          </div>
                          <button onClick={() => setManualAccount(null)} disabled={!!activatingEmail} className="text-[#A7B1CC] hover:text-white p-1" aria-label="Close"><X size={20} /></button>
                        </div>

                        <div className="rounded-[12px] border border-[#273456] bg-[#0B1227] p-4 mb-5 space-y-1.5 text-[13px]">
                          <p className="text-white font-semibold break-all">{manualAccount.email}</p>
                          <p className="text-[#A7B1CC]">{manualAccount.name || 'No name'} &middot; Joined {new Date(manualAccount.createdAt).toLocaleDateString()}</p>
                          {sub ? (
                            <>
                              <p className="text-[#A7B1CC]">Current package: <span className="text-white font-semibold">{PLAN_LABELS[sub.plan] || sub.plan}</span> &middot; TZS {sub.amount.toLocaleString()}</p>
                              <p className="text-[#A7B1CC]">Status: <span className="text-white font-semibold">{sub.status}</span> &middot; {manualAccount.active ? `Expires ${new Date(sub.expiresAt).toLocaleString()}` : `Ended ${new Date(sub.expiresAt).toLocaleString()}`}</p>
                              <p className="text-[#A7B1CC] break-all">Order: <span className="font-mono text-[#F8FAFF]">{sub.orderId}</span></p>
                              {sub.phone && <p className="text-[#A7B1CC]">Phone: <span className="text-[#F8FAFF]">{sub.phone}</span></p>}
                              {sub.manual && <p className="text-[#FFAA35]">Already manually verified by admin{sub.note ? `: ${sub.note}` : ''}</p>}
                            </>
                          ) : (
                            <p className="text-[#A7B1CC]">No package/subscription yet for this user.</p>
                          )}
                        </div>

                        <form onSubmit={handleManualVerify} className="space-y-4">
                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-[#A7B1CC]">Package to {pending ? 'verify' : 'add'}</label>
                            <select
                              value={manualPlan}
                              onChange={(e) => setManualPlan(e.target.value as 'day' | 'week' | 'month')}
                              className="w-full h-11 bg-[#182340] border border-[#273456] rounded-[10px] px-3.5 text-sm text-[#F8FAFF] focus:outline-none focus:border-[#713BFF]"
                            >
                              {(['day', 'week', 'month'] as const).map((key) => {
                                const p = pricingPlans[key]
                                const price = p ? (p.offer && p.offer > 0 && p.offer < p.amount ? p.offer : p.amount) : null
                                return <option key={key} value={key}>{PLAN_LABELS[key]}{price != null ? ` — TZS ${price.toLocaleString()}` : ''}</option>
                              })}
                            </select>
                          </div>
                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-[#A7B1CC]">Phone (optional)</label>
                            <input
                              type="text"
                              value={manualPhone}
                              onChange={(e) => setManualPhone(e.target.value)}
                              placeholder="Payment phone number"
                              className="w-full h-11 bg-[#182340] border border-[#273456] rounded-[10px] px-3.5 text-sm text-[#F8FAFF] placeholder-[#75819E] focus:outline-none focus:border-[#713BFF]"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-[#A7B1CC]">Verification note (optional)</label>
                            <input
                              type="text"
                              value={manualNote}
                              onChange={(e) => setManualNote(e.target.value)}
                              maxLength={200}
                              placeholder="e.g. Confirmed HaloPesa SMS / cash payment"
                              className="w-full h-11 bg-[#182340] border border-[#273456] rounded-[10px] px-3.5 text-sm text-[#F8FAFF] placeholder-[#75819E] focus:outline-none focus:border-[#713BFF]"
                            />
                          </div>
                          {manualError && (
                            <div className="bg-[#FF4D65]/10 border border-[#FF4D65]/40 rounded-[10px] p-3 text-xs text-[#FF4D65]">{manualError}</div>
                          )}
                          <div className="flex items-center justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setManualAccount(null)} disabled={!!activatingEmail}
                              className="h-11 px-4 rounded-[10px] bg-[#16213F] hover:bg-[#273456] text-sm font-semibold text-[#A7B1CC] transition-colors">
                              Cancel
                            </button>
                            <button type="submit" disabled={!!activatingEmail}
                              className="h-11 px-5 rounded-[10px] bg-[#10D994] hover:brightness-110 disabled:opacity-60 text-sm font-semibold text-[#070B18] transition-all">
                              {activatingEmail ? 'Working...' : pending ? 'Verify & Activate' : 'Verify & Add Package'}
                            </button>
                          </div>
                        </form>
                      </>
                    )
                  })()}
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'pricing' && (
          <>
            <div className="mb-5">
              <h2 className="text-[26px] font-bold text-white leading-tight">Pricing &amp; Offers</h2>
              <p className="text-[13px] text-[#A7B1CC] mt-1">Set standard prices and promotional offers for each subscription plan.</p>
            </div>

            <div className="rounded-[14px] border border-[#273456] bg-[#111A35] p-5 sm:p-6 mb-5">
              <div className="mb-4">
                <h3 className="text-[17px] font-semibold text-white">Subscription Pricing &amp; Offers</h3>
                <p className="text-xs text-[#A7B1CC] mt-0.5">Customers pay the offer price when set; the standard price is shown struck through.</p>
              </div>

              {pricingError && <div className="bg-[#FF4D65]/10 border border-[#FF4D65]/40 rounded-[10px] p-3 mb-4 text-sm text-[#FF4D65]">{pricingError}</div>}
              {pricingMsg && <div className="bg-[#10D994]/10 border border-[#10D994]/30 rounded-[10px] p-3 mb-4 text-sm text-[#10D994]">{pricingMsg}</div>}

              {pricingLoading ? (
                <div className="text-center py-10 text-[#A7B1CC] text-sm">Loading pricing...</div>
              ) : (
                <div className="overflow-x-auto rounded-[12px] border border-[#273456]">
                  <table className="w-full min-w-[980px] border-collapse text-left">
                    <thead>
                      <tr className="bg-[#16213F] text-[12px] uppercase tracking-wide text-[#75819E]">
                        <th className="px-4 py-3 font-semibold">Plan</th>
                        <th className="px-4 py-3 font-semibold">Duration</th>
                        <th className="px-4 py-3 font-semibold">Standard Price (TZS)</th>
                        <th className="px-4 py-3 font-semibold">Offer Price (TZS)</th>
                        <th className="px-4 py-3 font-semibold">Customer Pays (TZS)</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(['day', 'week', 'month'] as const).map((key) => {
                        const p = pricingPlans[key]
                        if (!p) return null
                        const isEditing = editingPlan === key
                        const standard = isEditing ? planDraft.amount : p.amount
                        const rawOffer = isEditing ? planDraft.offer : p.offer
                        const offer = rawOffer && rawOffer > 0 && rawOffer < standard ? rawOffer : null
                        const effective = offer ?? standard
                        return (
                          <tr key={key} className="border-t border-[#273456] hover:bg-[#16213F]/50 transition-colors">
                            <td className="px-4 py-3.5">
                              <span className="text-[14px] font-semibold text-white">{p.label}</span>
                            </td>
                            <td className="px-4 py-3.5 text-[14px] text-[#A7B1CC] whitespace-nowrap">{p.days} day{p.days === 1 ? '' : 's'}</td>
                            <td className="px-4 py-3.5">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min={1}
                                  value={planDraft.amount}
                                  onChange={(e) => setPlanDraft((prev) => ({ ...prev, amount: Number(e.target.value) }))}
                                  className="h-11 w-32 bg-[#182340] border border-[#273456] rounded-[10px] px-3 text-sm text-[#F8FAFF] focus:outline-none focus:border-[#713BFF]"
                                />
                              ) : (
                                <span className={`text-[14px] ${offer ? 'text-[#75819E] line-through' : 'text-[#F8FAFF] font-medium'}`}>{p.amount.toLocaleString()}</span>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min={1}
                                  value={planDraft.offer ?? ''}
                                  placeholder="No offer"
                                  onChange={(e) => setPlanDraft((prev) => ({ ...prev, offer: e.target.value === '' ? null : Number(e.target.value) }))}
                                  className="h-11 w-32 bg-[#182340] border border-[#273456] rounded-[10px] px-3 text-sm text-[#F8FAFF] placeholder-[#75819E] focus:outline-none focus:border-[#713BFF]"
                                />
                              ) : (
                                <span className="text-[14px] text-[#A7B1CC]">{offer ? offer.toLocaleString() : '—'}</span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              {offer ? (
                                <span className="inline-flex items-center gap-2">
                                  <span className="text-[13px] text-[#75819E] line-through">{standard.toLocaleString()}</span>
                                  <span className="text-[14px] font-bold text-[#10D994]">{effective.toLocaleString()}</span>
                                </span>
                              ) : (
                                <span className="text-[14px] font-bold text-[#F8FAFF]">{effective.toLocaleString()}</span>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className={`inline-flex items-center text-[12px] font-semibold px-2.5 py-1 rounded-md border whitespace-nowrap ${offer ? 'bg-[#10D994]/15 text-[#10D994] border-[#10D994]/30' : 'bg-[#16213F] text-[#A7B1CC] border-[#273456]'}`}>
                                {offer ? 'Offer Active' : 'Standard'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center justify-end gap-1.5">
                                {isEditing ? (
                                  <>
                                    <button
                                      onClick={() => applyEditPlan(key)}
                                      disabled={!planDraft.amount || planDraft.amount < 1}
                                      className="inline-flex items-center gap-1.5 h-11 px-3.5 bg-[#10D994] hover:brightness-110 disabled:opacity-50 rounded-[10px] text-[13px] font-semibold text-[#070B18] transition-all"
                                    >
                                      <Check size={14} /> Apply
                                    </button>
                                    <button
                                      onClick={() => setEditingPlan(null)}
                                      className="inline-flex items-center gap-1.5 h-11 px-3.5 bg-[#16213F] hover:bg-[#273456] border border-[#273456] rounded-[10px] text-[13px] font-semibold text-[#A7B1CC] hover:text-white transition-colors"
                                    >
                                      <X size={14} /> Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    onClick={() => startEditPlan(key)}
                                    className="inline-flex items-center gap-1.5 h-11 px-3.5 bg-[#16213F] hover:bg-[#273456] border border-[#273456] rounded-[10px] text-[13px] font-semibold text-[#A7B1CC] hover:text-white transition-colors"
                                  >
                                    <Pencil size={14} /> Edit
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 mt-5">
                <button
                  onClick={handleSavePricing}
                  disabled={pricingSaving}
                  className="inline-flex items-center gap-2 h-11 px-5 bg-[#713BFF] hover:bg-[#875CFF] disabled:opacity-60 rounded-[10px] text-sm font-semibold text-white transition-colors"
                >
                  {pricingSaving ? 'Saving...' : 'Save Changes'}
                </button>
                <button
                  onClick={clearOffers}
                  className="h-11 px-4 bg-[#16213F] hover:bg-[#273456] border border-[#273456] rounded-[10px] text-sm font-semibold text-[#A7B1CC] hover:text-white transition-colors"
                >
                  Clear Offers
                </button>
                <button
                  onClick={loadPricing}
                  className="inline-flex items-center gap-2 h-11 px-4 bg-[#16213F] hover:bg-[#273456] border border-[#273456] rounded-[10px] text-sm font-semibold text-[#A7B1CC] hover:text-white transition-colors"
                >
                  <RefreshCw size={15} className={pricingLoading ? 'animate-spin' : ''} /> Refresh
                </button>
              </div>
            </div>

            {Object.keys(pricingPlans).length > 0 && (
              <div>
                <h3 className="text-[17px] font-semibold text-white mb-3">Plan Preview</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {(['day', 'week', 'month'] as const).map((key) => {
                    const p = pricingPlans[key]
                    if (!p) return null
                    const offer = p.offer && p.offer > 0 && p.offer < p.amount ? p.offer : null
                    const effective = offer ?? p.amount
                    return (
                      <div key={key} className={`rounded-[14px] border p-5 ${offer ? 'border-[#713BFF] bg-[#713BFF]/5' : 'border-[#273456] bg-[#111A35]'}`}>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span className="text-[15px] font-semibold text-white">{p.label}</span>
                          {offer ? (
                            <span className="text-[11px] font-bold uppercase tracking-wide px-2 py-1 rounded-md bg-[#10D994]/15 text-[#10D994]">Offer</span>
                          ) : (
                            <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-1 rounded-md bg-[#16213F] text-[#A7B1CC]">{p.days} day{p.days === 1 ? '' : 's'}</span>
                          )}
                        </div>
                        <div className="flex items-end gap-2">
                          <span className="text-[30px] font-bold text-white leading-none">{effective.toLocaleString()}</span>
                          <span className="text-[13px] text-[#A7B1CC] mb-0.5">TZS</span>
                        </div>
                        {offer && (
                          <p className="mt-2 text-[13px] text-[#75819E]">Was <span className="line-through">{p.amount.toLocaleString()} TZS</span> — save {(p.amount - offer).toLocaleString()} TZS</p>
                        )}
                        <p className="mt-3 text-[13px] text-[#A7B1CC]">{p.days} day{p.days === 1 ? '' : 's'} access to all channels</p>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}
        </main>
      </div>
    </div>
  )
}