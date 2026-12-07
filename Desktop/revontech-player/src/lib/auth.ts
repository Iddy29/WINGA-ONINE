const ADMIN_USER = 'admin'
const ADMIN_PASS = 'kitonga2025'

const SESSION_KEY = 'kitonga_admin_session'
const PASS_KEY = 'kitonga_admin_pass'

export function login(username: string, password: string): boolean {
  return username === ADMIN_USER && password === ADMIN_PASS
}

export function createSession(password?: string): void {
  const token = Math.random().toString(36).slice(2) + Date.now().toString(36)
  sessionStorage.setItem(SESSION_KEY, token)
  if (password) sessionStorage.setItem(PASS_KEY, password)
}

export function isLoggedIn(): boolean {
  return !!sessionStorage.getItem(SESSION_KEY)
}

export function getAdminPass(): string {
  return sessionStorage.getItem(PASS_KEY) || ADMIN_PASS
}

export function logout(): void {
  sessionStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(PASS_KEY)
}
