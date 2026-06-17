import { useState } from 'react'
import type { Channel } from '../lib/types'
import { CATEGORIES } from '../lib/types'

interface Props {
  channels: Channel[]
  onPlay: (channel: Channel) => void
}

export default function ChannelGrid({ channels, onPlay }: Props) {
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('All')

  const categories = ['All', ...CATEGORIES.filter((c) => channels.some((ch) => ch.category === c))]

  const filtered = channels.filter((ch) => {
    const matchSearch = ch.name.toLowerCase().includes(search.toLowerCase())
    const matchCat = selectedCategory === 'All' || ch.category === selectedCategory
    return matchSearch && matchCat && ch.isActive && ch.visibleOnWebsite !== false
  })

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <header className="sticky top-0 z-40 bg-gray-950/95 backdrop-blur border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-2xl font-black tracking-tight">
              <span className="text-red-500">REVON</span>TECH TV
            </h1>
            <a href="/admin" className="text-xs bg-gray-800 hover:bg-gray-700 px-3 py-1.5 rounded-lg transition-colors">
              Admin
            </a>
          </div>
          <div className="flex gap-3">
            <input
              type="text"
              placeholder="Search channels..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-red-500/50 placeholder-gray-500"
            />
          </div>
          <div className="flex gap-2 mt-3 overflow-x-auto pb-1 scrollbar-none">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedCategory === cat
                    ? 'bg-red-600 text-white'
                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {filtered.length === 0 ? (
          <div className="text-center py-20 text-gray-500">
            <div className="text-4xl mb-3">📺</div>
            <p className="text-lg font-semibold">No channels found</p>
            <p className="text-sm mt-1">Try a different search or category</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {filtered.map((ch) => (
              <button
                key={ch.id}
                onClick={() => onPlay(ch)}
                className="group bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden hover:border-red-500/50 transition-all hover:scale-[1.02] text-left"
              >
                <div className="aspect-video bg-gray-800 relative overflow-hidden">
                  {ch.iconUrl ? (
                    <img
                      src={ch.iconUrl}
                      alt={ch.name}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                      loading="lazy"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none'
                      }}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-600 text-4xl">📺</div>
                  )}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-red-600/90 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity scale-75 group-hover:scale-100">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><polygon points="5,3 19,12 5,21"/></svg>
                    </div>
                  </div>
                  {ch.linkType === 'DRM' && (
                    <span className="absolute top-2 right-2 bg-yellow-600/90 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                      DRM
                    </span>
                  )}
                  {ch.requiresPayment && (
                    <span className="absolute top-2 left-2 bg-red-600/90 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                      PREMIUM
                    </span>
                  )}
                </div>
                <div className="p-3">
                  <p className="text-sm font-bold truncate">{ch.name}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">{ch.category}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
