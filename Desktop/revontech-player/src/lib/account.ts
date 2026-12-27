const TOKEN_KEY = 'kitonga_user_token'

export interface AccountUser {
  uid: string
  email: string
  name?: string
  createdAt: number
}

export interface AccountSubscription {
  email?: string
  plan: string
  phone: string
  orderId: string
  amount: number
  startedAt: number
  expiresAt: number
  status: string
  updatedAt: number
  previousExpiresAt?: number
  manual?: boolean
  note?: string
}

export interface AccountState {
  user: AccountUser
  subscription: AccountSubscription | null
}

export interface AdminAccount extends AccountUser {
  subscription: AccountSubscription | null
  active: boolean
  banned: boolean
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setAuthToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // ignore storage failures
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    // ignore
  }
}

async function readJson(res: Response): Promise<any> {
  return res.json().catch(() => ({}))
}

export async function signup(email: string, password: string, name = ''): Promise<AccountState> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name }),
  })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Sign up failed (HTTP ${res.status})`)
  setAuthToken(data.token)
  return { user: data.user, subscription: data.subscription || null }
}

export async function login(email: string, password: string): Promise<AccountState> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Sign in failed (HTTP ${res.status})`)
  setAuthToken(data.token)
  return { user: data.user, subscription: data.subscription || null }
}

export async function fetchMe(): Promise<AccountState | null> {
  const token = getAuthToken()
  if (!token) return null
  const res = await fetch('/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (res.status === 401) {
    clearAuthToken()
    return null
  }
  const data = await readJson(res)
  if (!res.ok || !data.ok) return null
  return { user: data.user, subscription: data.subscription || null }
}

export async function fetchAdminAccounts(adminPass: string): Promise<{ accounts: AdminAccount[]; total: number; paid: number; active: number }> {
  const res = await fetch('/api/admin/accounts', {
    headers: { 'X-Admin-Pass': adminPass },
  })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not load accounts (HTTP ${res.status})`)
  return data
}

export async function adminActivateSubscription(
  adminPass: string,
  email: string,
  plan: 'day' | 'week' | 'month',
  phone = '',
  note = '',
): Promise<AccountSubscription> {
  const res = await fetch('/api/admin/subscription', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Admin-Pass': adminPass },
    body: JSON.stringify({ action: 'activate', email, plan, phone, note }),
  })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not activate subscription (HTTP ${res.status})`)
  return data.subscription as AccountSubscription
}

export async function adminDeactivateSubscription(adminPass: string, email: string): Promise<void> {
  const res = await fetch('/api/admin/subscription', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Admin-Pass': adminPass },
    body: JSON.stringify({ action: 'deactivate', email }),
  })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not deactivate subscription (HTTP ${res.status})`)
}

export interface PlanSetting {
  amount: number
  days: number
  label: string
  offer: number | null
}

export async function fetchAdminPlans(adminPass: string): Promise<Record<string, PlanSetting>> {
  const res = await fetch('/api/admin/plans', { headers: { 'X-Admin-Pass': adminPass } })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not load plans (HTTP ${res.status})`)
  return data.plans as Record<string, PlanSetting>
}

export async function adminSetUserBanned(adminPass: string, email: string, banned: boolean): Promise<void> {
  const res = await fetch('/api/admin/ban', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Admin-Pass': adminPass },
    body: JSON.stringify({ email, banned }),
  })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not update account (HTTP ${res.status})`)
}

export async function adminCreateUser(adminPass: string, email: string, password: string, name: string): Promise<void> {
  const res = await fetch('/api/admin/accounts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Admin-Pass': adminPass },
    body: JSON.stringify({ email, password, name }),
  })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not create account (HTTP ${res.status})`)
}

export async function saveAdminPlans(adminPass: string, plans: Record<string, PlanSetting>): Promise<Record<string, PlanSetting>> {
  const res = await fetch('/api/admin/plans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Admin-Pass': adminPass },
    body: JSON.stringify({ plans }),
  })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not save plans (HTTP ${res.status})`)
  return data.plans as Record<string, PlanSetting>
}

export function logoutUser(): void {
  clearAuthToken()
}
