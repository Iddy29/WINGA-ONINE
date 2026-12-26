import { useState } from 'react'
import { Eye, EyeOff, Loader2, Lock, Mail, Tv2 } from 'lucide-react'
import { login, signup, type AccountState } from '../lib/account'

interface Props {
  onAuth: (state: AccountState) => void
}

export default function LoginScreen({ onAuth }: Props) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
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
    <div className="login-split">
      {/* Left promotional section */}
      <div className="login-promo">
        <img src="/players/player0.jpg" alt="" className="login-stadium-bg" onError={(e) => { e.currentTarget.style.display = 'none' }} />
        <div className="login-promo-overlay" />
        <div className="login-promo-content">
          <div className="login-promo-brand">
            <span className="login-promo-name">KARIU</span>
            <span className="login-promo-site">KITOGA.DIGITAL</span>
          </div>
          <p className="login-promo-tagline">Watch &bull; Enjoy &bull; Stay Connected</p>
          <h1 className="login-promo-headline">Your Favourite TV,<br />Sports &amp; More</h1>
          <div className="login-promo-teams">
            <span className="login-team-dot simba" />
            <span className="login-team-label">Simba SC</span>
            <span className="login-team-divider" />
            <span className="login-team-dot yanga" />
            <span className="login-team-label">Yanga SC</span>
          </div>
        </div>
        <img src="/players/player0.jpg" alt="Simba SC player" className="login-player-cutout simba" onError={(e) => { e.currentTarget.style.display = 'none' }} />
        <img src="/players/player1.jpg" alt="Yanga SC player" className="login-player-cutout yanga" onError={(e) => { e.currentTarget.style.display = 'none' }} />
      </div>

      {/* Right authentication section */}
      <div className="login-form-side">
        <div className="login-panel">
          <div className="login-logo">
            <span className="login-logo-icon"><Tv2 size={22} /></span>
            <span className="login-logo-text">KARIU <span>KITOGA.DIGITAL</span></span>
          </div>

          <h2 className="login-heading">Welcome Back</h2>
          <p className="login-subheading">Please login to your account.</p>

          <div className="login-mode-tabs">
            <button type="button" onClick={() => { setMode('login'); setError('') }} className={`login-tab${mode === 'login' ? ' active' : ''}`}>Sign in</button>
            <button type="button" onClick={() => { setMode('signup'); setError('') }} className={`login-tab${mode === 'signup' ? ' active' : ''}`}>Create account</button>
          </div>

          <form onSubmit={submit} className="login-form">
            {mode === 'signup' && (
              <div className="login-field">
                <label className="login-label">Name</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="login-input" />
              </div>
            )}

            <div className="login-field">
              <label className="login-label">Email address</label>
              <div className="login-input-wrap">
                <Mail size={17} className="login-input-icon" />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" autoComplete="email" className="login-input with-icon" />
              </div>
            </div>

            <div className="login-field">
              <label className="login-label">Password</label>
              <div className="login-input-wrap">
                <Lock size={17} className="login-input-icon" />
                <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="login-input with-icon" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="login-eye-btn">
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {mode === 'login' && (
              <div className="login-forgot-row">
                <a href="#" className="login-forgot-link">Forgot password?</a>
              </div>
            )}

            {error && <div className="login-error">{error}</div>}

            <button type="submit" disabled={loading} className="login-submit-btn">
              {loading && <Loader2 size={18} className="animate-spin" />}
              {loading ? 'Please wait...' : mode === 'login' ? 'Login' : 'Create account'}
            </button>
          </form>

          <p className="login-bottom-text">
            Don't have an account?{' '}
            <button type="button" onClick={() => { setMode('signup'); setError('') }} className="login-signup-link">Sign up</button>
          </p>
        </div>
      </div>
    </div>
  )
}
