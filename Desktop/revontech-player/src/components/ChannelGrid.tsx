import { useState } from 'react'
import {
  Baby, Bell, ChevronRight, Circle, Crown, Film, HelpCircle, Home,
  Music2, Newspaper, Play, Radio, Search, Settings, Sparkles,
  Trophy, Tv, Tv2, User,
} from 'lucide-react'
import type { Channel } from '../lib/types'

interface Props {
  channels: Channel[]
  onPlay: (channel: Channel) => void
  onSubscribe?: () => void
  userEmail?: string
  daysLeft?: number
  subscribed?: boolean
}

const sidebarCategories = [
  { id: 'all', label: 'Home', icon: Home, cat: 'All' },
  { id: 'live', label: 'Live TV', icon: Radio, cat: 'All' },
  { id: 'movie', label: 'Movies', icon: Film, cat: 'Movie' },
  { id: 'series', label: 'Series', icon: Tv, cat: 'All' },
  { id: 'kids', label: 'Kids', icon: Baby, cat: 'Kids' },
  { id: 'sport', label: 'Sports', icon: Trophy, cat: 'Sport' },
  { id: 'music', label: 'Music', icon: Music2, cat: 'Music' },
  { id: 'news', label: 'News', icon: Newspaper, cat: 'News' },
]

const categoryPills = ['All', 'Sport', 'Movie', 'Music', 'News', 'Kids', 'General']

export default function ChannelGrid({ channels, onPlay, onSubscribe, userEmail, daysLeft, subscribed }: Props) {
  const [search, setSearch] = useState('')
  const [activeNav, setActiveNav] = useState('all')
  const [activePill, setActivePill] = useState('All')

  const availableChannels = channels.filter(
    (ch) => ch.isActive && ch.visibleOnWebsite !== false,
  )

  const currentCategory = activePill === 'All' ? '' : activePill
  const filtered = availableChannels.filter((ch) => {
    const matchSearch = ch.name.toLowerCase().includes(search.trim().toLowerCase())
    const matchCat = !currentCategory || ch.category === currentCategory
    return matchSearch && matchCat
  })

  const featured = availableChannels.find((ch) => ch.category === 'Sport') ?? availableChannels[0]
  const popular = filtered.slice(0, 6)
  const recommended = filtered.slice(6, 12)
  const hasMore = filtered.length > 12

  return (
    <div className="app-layout">
      {/* ===== Sidebar ===== */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <span className="sidebar-logo-icon"><Tv2 size={20} /></span>
          <span className="sidebar-logo-text">KITONGA<span>TV</span></span>
        </div>

        <nav className="sidebar-nav">
          {sidebarCategories.map(({ id, label, icon: Icon, cat }) => (
            <button
              key={id}
              className={`sidebar-item${activeNav === id ? ' active' : ''}`}
              onClick={() => { setActiveNav(id); setActivePill(cat) }}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className="sidebar-item">
            <Settings size={18} strokeWidth={1.8} />
            <span>Settings</span>
          </button>
          <button className="sidebar-item">
            <HelpCircle size={18} strokeWidth={1.8} />
            <span>Help</span>
          </button>

          <div className="sidebar-premium-card">
            <Crown size={20} className="sidebar-premium-icon" />
            {subscribed ? (
              <>
                <p className="sidebar-premium-title">Premium Active</p>
                <p className="sidebar-premium-desc">{daysLeft} days remaining</p>
              </>
            ) : (
              <>
                <p className="sidebar-premium-title">Upgrade to Premium</p>
                <p className="sidebar-premium-desc">Unlock all channels</p>
              </>
            )}
            <button className="sidebar-upgrade-btn" onClick={onSubscribe}>
              <Sparkles size={13} /> {subscribed ? 'Extend' : 'Upgrade Now'}
            </button>
          </div>

          <div className="sidebar-help-card">
            <HelpCircle size={18} />
            <div>
              <p className="sidebar-help-title">Need Help?</p>
              <p className="sidebar-help-desc">Contact Support</p>
            </div>
          </div>
        </div>
      </aside>

      {/* ===== Main Area ===== */}
      <main className="main-area">
        {/* Top Bar */}
        <header className="topbar">
          <div className="topbar-search">
            <Search size={18} className="topbar-search-icon" />
            <input
              type="search"
              placeholder="Search for channels, movies or series..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="topbar-actions">
            <button className="topbar-bell">
              <Bell size={20} />
              <span className="topbar-bell-dot" />
            </button>
            <div className="topbar-profile">
              <div className="topbar-avatar"><User size={18} /></div>
              <span className="topbar-username">{userEmail ? userEmail.split('@')[0] : 'Guest'}</span>
            </div>
          </div>
        </header>

        <div className="main-scroll">
          {/* Hero Banner */}
          {featured && (
            <section className="hero-banner">
              <div className="hero-banner-bg" style={featured.iconUrl ? { backgroundImage: `url(${featured.iconUrl})` } : undefined} />
              <div className="hero-banner-shade" />
              <div className="hero-banner-content">
                <div className="hero-banner-live"><span className="hero-live-dot" /> LIVE NOW</div>
                <h1 className="hero-banner-title">{featured.name}</h1>
                <p className="hero-banner-desc">
                  {featured.category} · Catch the latest action, stories and sounds — pick a channel and settle in.
                </p>
                <div className="hero-banner-actions">
                  <button className="hero-watch-btn" onClick={() => onPlay(featured)}>
                    <Play size={17} fill="currentColor" /> Watch Now
                  </button>
                  <button className="hero-info-btn">
                    More Info <ChevronRight size={15} />
                  </button>
                </div>
              </div>
              <div className="hero-banner-dots">
                <span className="hero-dot active" />
                <span className="hero-dot" />
                <span className="hero-dot" />
              </div>
            </section>
          )}

          {/* Welcome Text */}
          <div className="welcome-text">
            <p className="welcome-eyebrow"><Radio size={14} /> Karibu</p>
            <h1>ANGALIA TV <span>ONLINE</span></h1>
            <p className="welcome-desc">Catch the latest action, stories and sounds — pick a channel and settle in.</p>
          </div>

          {/* Category Pills */}
          <nav className="cat-pills">
            {categoryPills.map((cat) => (
              <button
                key={cat}
                className={`cat-pill${activePill === cat ? ' active' : ''}`}
                onClick={() => setActivePill(cat)}
              >
                {cat === 'All' ? 'All' : cat}
              </button>
            ))}
            <button className="cat-pill view-all">View All</button>
          </nav>

          {/* Popular Channels */}
          <section className="channel-row-section">
            <h3 className="row-title">Popular Channels</h3>
            <div className="channel-row">
              {popular.map((ch) => (
                <button key={ch.id ?? ch.name} className="row-card" onClick={() => onPlay(ch)}>
                  <div className="row-card-art">
                    {ch.iconUrl ? (
                      <img src={ch.iconUrl} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                    ) : <Tv2 size={32} className="row-card-fallback" />}
                    <span className="row-live-badge"><Circle size={6} fill="#22c55e" /> LIVE</span>
                    {ch.requiresPayment && <span className="row-premium">PREMIUM</span>}
                    <span className="row-play-btn"><Play size={18} fill="currentColor" /></span>
                  </div>
                  <div className="row-card-info">
                    <span className="row-card-name">{ch.name}</span>
                    <span className="row-card-cat"><span className="row-red-dot" /> {ch.category}</span>
                  </div>
                </button>
              ))}
              {popular.length === 0 && <p className="row-empty">No channels found.</p>}
            </div>
          </section>

          {/* Recommended */}
          <section className="channel-row-section">
            <h3 className="row-title">Recommended for You</h3>
            <div className="channel-row">
              {recommended.map((ch) => (
                <button key={ch.id ?? ch.name} className="row-card" onClick={() => onPlay(ch)}>
                  <div className="row-card-art">
                    {ch.iconUrl ? (
                      <img src={ch.iconUrl} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                    ) : <Tv2 size={32} className="row-card-fallback" />}
                    <span className="row-live-badge"><Circle size={6} fill="#22c55e" /> LIVE</span>
                    {ch.requiresPayment && <span className="row-premium">PREMIUM</span>}
                    <span className="row-play-btn"><Play size={18} fill="currentColor" /></span>
                  </div>
                  <div className="row-card-info">
                    <span className="row-card-name">{ch.name}</span>
                    <span className="row-card-cat"><span className="row-red-dot" /> {ch.category}</span>
                  </div>
                </button>
              ))}
              {recommended.length === 0 && <p className="row-empty">No more channels.</p>}
            </div>
          </section>

          {/* All channels grid (when searching or viewing all) */}
          {(search || hasMore) && filtered.length > 0 && (
            <section className="channel-row-section">
              <h3 className="row-title">All Channels</h3>
              <div className="all-channels-grid">
                {filtered.map((ch) => (
                  <button key={ch.id ?? ch.name} className="row-card" onClick={() => onPlay(ch)}>
                    <div className="row-card-art">
                      {ch.iconUrl ? (
                        <img src={ch.iconUrl} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                      ) : <Tv2 size={32} className="row-card-fallback" />}
                      <span className="row-live-badge"><Circle size={6} fill="#22c55e" /> LIVE</span>
                      {ch.requiresPayment && <span className="row-premium">PREMIUM</span>}
                      <span className="row-play-btn"><Play size={18} fill="currentColor" /></span>
                    </div>
                    <div className="row-card-info">
                      <span className="row-card-name">{ch.name}</span>
                      <span className="row-card-cat"><span className="row-red-dot" /> {ch.category}</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          <footer className="site-footer-new">
            <span>© 2026 Angalia TV Online</span>
            <a href="/admin">Admin</a>
          </footer>
        </div>
      </main>
    </div>
  )
}
