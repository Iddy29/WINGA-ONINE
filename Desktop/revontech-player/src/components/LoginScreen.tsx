import { useState } from 'react'
import { Loader2, Lock, Mail, Tv2, User } from 'lucide-react'
import { login, signup, type AccountState } from '../lib/account'

interface Props {
  onAuth: (state: AccountState) => void
}

export default function LoginScreen({ onAuth }: Props) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!email.trim()) { setError('Enter your email address'); return }
    if (password.length < 6) { setError('Password must be at least 6 characters'); return }
    setLoading(true)
    try {
      const state = mode === 'signup'
        ? await signup(email.trim(), password, name.trim())
        : await login(email.trim(), password)
      onAuth(state)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0d0e11] px-4" style={{ fontFamily: 'Poppins, sans-serif' }}>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0d0e11] shadow-lg" style={{ boxShadow: '0 8px 24px rgba(27,58,92,.2)' }}>
            <Tv2 size={30} className="text-[#e5573f]" />
          </div>
          <h1 className="text-3xl font-extrabold text-[#f7f5f2]" style={{ fontWeight: 800 }}>
            KITONGA<span className="text-[#e5573f]"> TV</span>
          </h1>
          <p className="mt-1 text-sm text-[#92939a] font-medium">
            {mode === 'login' ? 'Sign in to watch live TV' : 'Create your account to start watching'}
          </p>
        </div>

        <div className="mb-4 flex rounded-2xl border border-[#2a2b30] bg-[#1b1c20] p-1 text-sm shadow-sm">
          <button
            type="button"
            onClick={() => { setMode('login'); setError('') }}
            className={`flex-1 rounded-xl py-2.5 font-semibold transition-all ${mode === 'login' ? 'bg-[#0d0e11] text-white shadow-md' : 'text-[#92939a] hover:text-[#f7f5f2]'}`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError('') }}
            className={`flex-1 rounded-xl py-2.5 font-semibold transition-all ${mode === 'signup' ? 'bg-[#0d0e11] text-white shadow-md' : 'text-[#92939a] hover:text-[#f7f5f2]'}`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-3xl border border-[#2a2b30] bg-[#1b1c20] p-6 shadow-lg" style={{ boxShadow: '0 4px 24px rgba(27,58,92,.08)' }}>
          {mode === 'signup' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#92939a]">Name</label>
              <div className="flex items-center gap-2 rounded-2xl border border-[#283244] bg-[#0D1118] px-3 py-2.5 focus-within:border-[#FFD21C] transition-colors">
                <User size={16} className="text-[#777980]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full bg-transparent text-sm text-[#f7f5f2] outline-none placeholder-[#9CA3AF]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#92939a]">Email (Gmail)</label>
            <div className="flex items-center gap-2 rounded-2xl border border-[#283244] bg-[#0D1118] px-3 py-2.5 focus-within:border-[#FFD21C] transition-colors">
              <Mail size={16} className="text-[#777980]" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                autoComplete="email"
                className="w-full bg-transparent text-sm text-[#f7f5f2] outline-none placeholder-[#9CA3AF]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#92939a]">Password</label>
            <div className="flex items-center gap-2 rounded-2xl border border-[#283244] bg-[#0D1118] px-3 py-2.5 focus-within:border-[#FFD21C] transition-colors">
              <Lock size={16} className="text-[#777980]" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="w-full bg-transparent text-sm text-[#f7f5f2] outline-none placeholder-[#9CA3AF]"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-600">{error}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5573f] py-3 text-sm font-bold text-[#f7f5f2] transition-all hover:bg-[#f0634a] disabled:opacity-60"
            style={{ boxShadow: '0 4px 16px rgba(255,210,0,.3)' }}
          >
            {loading && <Loader2 size={16} className="animate-spin" />}
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="mt-4 text-center text-[11px] text-[#777980]">
          Use your Gmail or any email address. Paid channels require an active subscription.
        </p>
        <div className="mt-2 text-center">
          <a href="/admin" className="text-[11px] text-[#92939a] hover:text-[#e5573f] transition-colors">Admin login</a>
        </div>
      </div>
    </div>
  )
}
