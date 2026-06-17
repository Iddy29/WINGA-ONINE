import { useState, useEffect } from 'react'
import type { Channel } from '../lib/types'
import { CATEGORIES, LINK_TYPES } from '../lib/types'
import { getChannels, addChannel, updateChannel, deleteChannel } from '../lib/api'

export default function AdminPanel() {
  const [channels, setChannels] = useState<Channel[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Channel | null>(null)

  const emptyChannel: Omit<Channel, 'id' | 'createdAt'> = {
    name: '', streamUrl: '', iconUrl: '', category: 'General',
    linkType: 'HLS', drmKid: '', drmKey: '',
    isActive: true, requiresPayment: false, order: 0,
    visibleOnWebsite: true, hidden: false,
  }

  const [form, setForm] = useState(emptyChannel)

  useEffect(() => {
    loadChannels()
  }, [])

  async function loadChannels() {
    setLoading(true)
    const chs = await getChannels()
    setChannels(chs.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)))
    setLoading(false)
  }

  function startEdit(ch: Channel) {
    setEditing(ch)
    setForm({
      name: ch.name, streamUrl: ch.streamUrl, iconUrl: ch.iconUrl,
      category: ch.category, linkType: ch.linkType,
      drmKid: ch.drmKid, drmKey: ch.drmKey,
      isActive: ch.isActive, requiresPayment: ch.requiresPayment,
      order: ch.order, visibleOnWebsite: ch.visibleOnWebsite, hidden: ch.hidden,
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

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <header className="sticky top-0 z-40 bg-gray-950/95 backdrop-blur border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <a href="/" className="text-gray-400 hover:text-white transition-colors">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            </a>
            <h1 className="text-xl font-black">Channel Manager</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-400">{channels.length} channels</span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 mb-8">
          <h2 className="text-lg font-bold mb-4">{editing ? `Edit: ${editing.name}` : 'Add New Channel'}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Name</label>
              <input type="text" value={form.name} onChange={(e) => updateField('name', e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Stream URL</label>
              <input type="text" value={form.streamUrl} onChange={(e) => updateField('streamUrl', e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Icon URL</label>
              <input type="text" value={form.iconUrl} onChange={(e) => updateField('iconUrl', e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Category</label>
              <select value={form.category} onChange={(e) => updateField('category', e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Link Type</label>
              <select value={form.linkType} onChange={(e) => updateField('linkType', e.target.value as Channel['linkType'])}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50">
                {LINK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Order</label>
              <input type="number" value={form.order} onChange={(e) => updateField('order', parseInt(e.target.value) || 0)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500/50" />
            </div>
            {form.linkType === 'DRM' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1">DRM Key ID (kid)</label>
                  <input type="text" value={form.drmKid} onChange={(e) => updateField('drmKid', e.target.value)}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-red-500/50" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1">DRM Key</label>
                  <input type="text" value={form.drmKey} onChange={(e) => updateField('drmKey', e.target.value)}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-red-500/50" />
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
          </div>
          <div className="flex gap-3 mt-4">
            <button onClick={handleSave}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 rounded-lg text-sm font-semibold transition-colors">
              {editing ? 'Update Channel' : 'Add Channel'}
            </button>
            {editing && (
              <button onClick={cancelEdit}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm transition-colors">
                Cancel
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-10 text-gray-500">Loading channels...</div>
        ) : (
          <div className="space-y-2">
            {channels.map((ch) => (
              <div key={ch.id} className="bg-gray-900 border border-gray-800 rounded-xl p-4 flex items-center gap-4">
                <div className="w-16 h-10 bg-gray-800 rounded-lg overflow-hidden flex-shrink-0">
                  {ch.iconUrl ? (
                    <img src={ch.iconUrl} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-600 text-lg">📺</div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold truncate">{ch.name}</p>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${ch.linkType === 'DRM' ? 'bg-yellow-600/30 text-yellow-400' : ch.linkType === 'DASH' ? 'bg-blue-600/30 text-blue-400' : 'bg-green-600/30 text-green-400'}`}>
                      {ch.linkType}
                    </span>
                    {ch.requiresPayment && <span className="text-[10px] font-bold bg-red-600/30 text-red-400 px-1.5 py-0.5 rounded">PAID</span>}
                    {!ch.isActive && <span className="text-[10px] font-bold bg-gray-600/30 text-gray-400 px-1.5 py-0.5 rounded">INACTIVE</span>}
                    {ch.hidden && <span className="text-[10px] font-bold bg-purple-600/30 text-purple-400 px-1.5 py-0.5 rounded">HIDDEN</span>}
                  </div>
                  <p className="text-[11px] text-gray-500 mt-0.5 truncate">{ch.streamUrl}</p>
                  <p className="text-[10px] text-gray-600 mt-0.5">{ch.category} · Order: {ch.order}</p>
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <button onClick={() => startEdit(ch)}
                    className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 rounded-lg text-xs transition-colors">
                    Edit
                  </button>
                  <button onClick={() => handleDelete(ch.id!)}
                    className="px-3 py-1.5 bg-red-900/30 hover:bg-red-900/50 text-red-400 rounded-lg text-xs transition-colors">
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
