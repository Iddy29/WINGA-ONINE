const ADMIN_USER = 'admin'

const SESSION_KEY = 'kitonga_admin_session'
const PASS_KEY = 'kitonga_admin_pass'

export async function login(username: string, password: string): Promise<boolean> {
  if (username !== ADMIN_USER || !password) return false
  try {
    const res = await fetch('/api/admin/accounts', {
      headers: { 'X-Admin-Pass': password },
      cache: 'no-store',
    })
    if (res.ok) return true
    if (res.status === 401) return false
    const data = await res.json().catch(() => null)
    return res.status === 503 && !!data?.storageUnavailable
  } catch {
    return false
  }
}

export function createSession(password?: string): void {
  const token = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)) + Date.now().toString(36)
  sessionStorage.setItem(SESSION_KEY, token)
  if (password) sessionStorage.setItem(PASS_KEY, password)
}

export function isLoggedIn(): boolean {
  return !!sessionStorage.getItem(SESSION_KEY) && !!sessionStorage.getItem(PASS_KEY)
}

export function getAdminPass(): string {
  return sessionStorage.getItem(PASS_KEY) || ''
}

export function logout(): void {
  sessionStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(PASS_KEY)
}
