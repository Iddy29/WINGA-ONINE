import { useState } from 'react'
import {
  Baby,
  ChevronRight,
  Clapperboard,
  Compass,
  Film,
  Flame,
  Music2,
  Newspaper,
  Play,
  Radio,
  Search,
  Tv2,
  Trophy,
} from 'lucide-react'
import { Crown, Sparkles } from 'lucide-react'
import type { Channel } from '../lib/types'
import { CATEGORIES } from '../lib/types'
import HeroStage from './HeroStage'

interface Props {
  channels: Channel[]
  onPlay: (channel: Channel) => void
}

const categoryIcons: Record<string, typeof Tv2> = {
  All: Compass,
  Sport: Trophy,
  Movie: Film,
  Music: Music2,
  News: Newspaper,
  Kids: Baby,
  Religion: Flame,
  General: Tv2,
  Wild: Flame,
  'FREE CHANNELS': Radio,
}

export default function ChannelGrid({ channels, onPlay }: Props) {
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('All')

  const categories = ['All', ...CATEGORIES.filter((category) =>
    channels.some((channel) => channel.category === category),
  )]
  const availableChannels = channels.filter(
    (channel) => channel.isActive && channel.visibleOnWebsite !== false,
  )
  const filtered = availableChannels.filter((channel) => {
    const matchesSearch = channel.name.toLowerCase().includes(search.trim().toLowerCase())
    const matchesCategory = selectedCategory === 'All' || channel.category === selectedCategory
    return matchesSearch && matchesCategory
  })
  return (
    <div className="tv-app">
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="/" aria-label="Kitonga TV home">
            <span className="brand-mark"><Tv2 size={21} strokeWidth={2.4} /></span>
            <span className="brand-name">KITONGA<span>TV</span></span>
          </a>
          <label className="search-box">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              placeholder="Find your next favorite channel"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search channels"
            />
            <span className="search-shortcut">LIVE TV</span>
          </label>
          <div className="header-live"><span className="live-dot" /> Your screen, your world</div>
        </div>
      </header>

      <main className="page-content">
        <HeroStage channels={availableChannels}>
          <div className="welcome-row">
            <div>
              <p className="eyebrow"><Radio size={15} aria-hidden="true" /> Welcome to</p>
              <h1 id="welcome-title">ANGALIA TV <span>ONLINE</span></h1>
              <p>Catch the latest action, stories and sounds — pick a channel and settle in.</p>
            </div>
            <div className="channel-count"><strong>{availableChannels.length}</strong><span>channels to explore</span></div>
          </div>
        </HeroStage>

        <section className="browse-section" aria-label="Browse channels">
          <div className="browse-heading">
            <div>
              <span className="section-kicker">THE GOOD STUFF</span>
              <h2>{selectedCategory === 'All' ? 'Explore channels' : selectedCategory}</h2>
            </div>
            <span className="results-count">{filtered.length} CHANNEL{filtered.length === 1 ? '' : 'S'}</span>
          </div>

          <nav className="category-list" aria-label="Channel categories">
            {categories.map((category) => {
              const CategoryIcon = categoryIcons[category] ?? Clapperboard
              const selected = selectedCategory === category
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`category-button${selected ? ' is-selected' : ''}`}
                  aria-pressed={selected}
                >
                  <CategoryIcon size={16} strokeWidth={1.9} />
                  {category === 'All' ? 'For you' : category}
                </button>
              )
            })}
          </nav>

          {filtered.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon"><Search size={24} /></span>
              <h3>No channels found</h3>
              <p>Try another search or choose a different category.</p>
              <button type="button" onClick={() => { setSearch(''); setSelectedCategory('All') }}>Show all channels</button>
            </div>
          ) : (
            <div className="channel-grid">
              {filtered.map((channel, index) => (
                <button
                  key={channel.id ?? channel.name}
                  type="button"
                  onClick={() => onPlay(channel)}
                  className="channel-card"
                  aria-label={`Watch ${channel.name}, ${channel.category}${channel.requiresPayment ? ', premium' : ''}`}
                >
                  <span className="channel-art">
                    <Tv2 size={36} strokeWidth={1.2} className="channel-art-fallback" />
                    {channel.iconUrl && (
                      <img
                        src={channel.iconUrl}
                        alt=""
                        loading="lazy"
                        onError={(event) => { event.currentTarget.style.display = 'none' }}
                      />
                    )}
                    <span className="card-index">{String(index + 1).padStart(2, '0')}</span>
                    {channel.requiresPayment && <span className="premium-tag">PREMIUM</span>}
                    <span className="card-play"><Play size={16} fill="currentColor" /></span>
                  </span>
                  <span className="channel-info">
                    <span className="channel-title">{channel.name}</span>
                    <span className="channel-subtitle"><span className="live-dot" />{channel.category}<ChevronRight className="card-arrow" size={15} /></span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="premium-banner">
          <div className="premium-banner-inner">
            <div className="premium-banner-icon"><Crown size={32} /></div>
            <div className="premium-banner-text">
              <h3>Angalia TV Premium</h3>
              <p>Unlock all premium channels — sport, movies, and more. Plans from TZS 1,000/day.</p>
            </div>
            <button className="premium-banner-btn" onClick={() => {}}>
              <Sparkles size={16} /> Upgrade Now
            </button>
          </div>
        </section>

        <footer className="site-footer">
          <a className="brand footer-brand" href="/" aria-label="Kitonga TV home">
            <span className="brand-mark"><Tv2 size={18} strokeWidth={2.4} /></span>
            <span className="brand-name">KITONGA<span>TV</span></span>
          </a>
          <span>Good entertainment, right at home.</span>
          <a className="admin-link" href="/admin">Admin <ChevronRight size={13} /></a>
        </footer>
      </main>
    </div>
  )
}
