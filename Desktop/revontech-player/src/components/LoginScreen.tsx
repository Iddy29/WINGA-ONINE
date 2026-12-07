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
    <div className="flex min-h-screen items-center justify-center bg-gray-950 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-600">
            <Tv2 size={28} />
          </div>
          <h1 className="text-3xl font-black text-white">
            <span className="text-red-500">KI</span>TONGA TV
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {mode === 'login' ? 'Sign in to watch live TV' : 'Create your account to start watching'}
          </p>
        </div>

        <div className="mb-4 flex rounded-xl border border-gray-800 bg-gray-900 p-1 text-sm">
          <button
            type="button"
            onClick={() => { setMode('login'); setError('') }}
            className={`flex-1 rounded-lg py-2 font-semibold transition-colors ${mode === 'login' ? 'bg-red-600 text-white' : 'text-gray-400 hover:text-white'}`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError('') }}
            className={`flex-1 rounded-lg py-2 font-semibold transition-colors ${mode === 'signup' ? 'bg-red-600 text-white' : 'text-gray-400 hover:text-white'}`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-gray-800 bg-gray-900 p-6">
          {mode === 'signup' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-400">Name</label>
              <div className="flex items-center gap-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 focus-within:border-red-500/60">
                <User size={16} className="text-gray-500" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full bg-transparent text-sm text-white outline-none placeholder-gray-600"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-400">Email (Gmail)</label>
            <div className="flex items-center gap-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 focus-within:border-red-500/60">
              <Mail size={16} className="text-gray-500" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                autoComplete="email"
                className="w-full bg-transparent text-sm text-white outline-none placeholder-gray-600"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-400">Password</label>
            <div className="flex items-center gap-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 focus-within:border-red-500/60">
              <Lock size={16} className="text-gray-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="w-full bg-transparent text-sm text-white outline-none placeholder-gray-600"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-700 bg-red-900/40 p-3 text-xs text-red-300">{error}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 py-3 text-sm font-bold transition-colors hover:bg-red-700 disabled:opacity-60"
          >
            {loading && <Loader2 size={16} className="animate-spin" />}
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="mt-4 text-center text-[11px] text-gray-600">
          Use your Gmail or any email address. Paid channels require an active subscription.
        </p>
        <div className="mt-2 text-center">
          <a href="/admin" className="text-[11px] text-gray-600 hover:text-gray-400">Admin login</a>
        </div>
      </div>
    </div>
  )
}
