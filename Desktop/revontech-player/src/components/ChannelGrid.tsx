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
  const featured = availableChannels.find((channel) => channel.category === 'Sport') ?? availableChannels[0]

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
              <p className="eyebrow"><Radio size={15} aria-hidden="true" /> All your favorites, in one place</p>
              <h1 id="welcome-title">A little more <span>entertainment.</span></h1>
              <p>Catch the latest action, stories and sounds — pick a channel and settle in.</p>
            </div>
            <div className="channel-count"><strong>{availableChannels.length}</strong><span>channels to explore</span></div>
          </div>
        </HeroStage>

        {featured && !search && selectedCategory === 'All' && (
          <section className="featured-card" aria-label="Featured channel">
            <div className="featured-backdrop" style={featured.iconUrl ? { backgroundImage: `url(${JSON.stringify(featured.iconUrl).slice(1, -1)})` } : undefined} />
            <div className="featured-shade" />
            <div className="featured-content">
              <div className="featured-label"><span className="live-dot" /> ON AIR NOW <span className="label-divider">/</span> EDITOR&apos;S PICK</div>
              <span className="featured-category">{featured.category} · FEATURED CHANNEL</span>
              <h2>{featured.name}</h2>
              <p>Make yourself at home. Your next great watch is just one click away.</p>
              <button className="watch-button" onClick={() => onPlay(featured)}>
                <Play size={17} fill="currentColor" /> Watch channel
              </button>
            </div>
            <div className="featured-art" aria-hidden="true">
              {featured.iconUrl ? <img src={featured.iconUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '18px' }} /> : <Tv2 size={64} />}
              <span><span className="live-dot" /> ON AIR</span>
            </div>
            <div className="featured-number" aria-hidden="true">01</div>
          </section>
        )}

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
                    <span className="card-play"><Play size={16} fill="currentColor" /></span>
                    {channel.requiresPayment && <span className="premium-tag">PREMIUM</span>}
                    <span className="card-index">{String(index + 1).padStart(2, '0')}</span>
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
