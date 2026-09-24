const ADMIN_USER = 'admin'
const ADMIN_PASS = 'kitonga2025'

export function login(username: string, password: string): boolean {
  return username === ADMIN_USER && password === ADMIN_PASS
}

export function createSession(): void {
  const token = Math.random().toString(36).slice(2) + Date.now().toString(36)
  sessionStorage.setItem('kitonga_admin_session', token)
}

export function isLoggedIn(): boolean {
  return !!sessionStorage.getItem('kitonga_admin_session')
}

export function logout(): void {
  sessionStorage.removeItem('kitonga_admin_session')
}