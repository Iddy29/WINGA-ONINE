import crypto from 'node:crypto'
import process from 'node:process'
import { put, get, head, list, del } from '@vercel/blob'

const USERS_PREFIX = 'users/'
const SUBS_PREFIX = 'subscriptions/'
const ORDERS_PREFIX = 'orders/'

export interface AccountUser {
  uid: string
  email: string
  name?: string
  salt: string
  passwordHash: string
  createdAt: number
  role: 'user'
  banned?: boolean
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

export interface PublicUser {
  uid: string
  email: string
  name?: string
  createdAt: number
}

export const SUBSCRIPTION_PLANS: Record<string, { amount: number; days: number; label: string; offer: number | null }> = {
  day: { amount: 1000, days: 1, label: '1 Day', offer: null },
  week: { amount: 3000, days: 7, label: '1 Week', offer: null },
  month: { amount: 5000, days: 30, label: '1 Month', offer: null },
}

export interface PlanSetting {
  amount: number
  days: number
  label: string
  offer: number | null
}

const PLANS_PATH = 'settings/plans.json'

export function effectivePrice(plan: PlanSetting): number {
  const offer = Number(plan.offer)
  const amount = Number(plan.amount)
  return offer > 0 && offer < amount ? offer : amount
}

export async function getPlans(): Promise<Record<string, PlanSetting>> {
  const saved = await readJson<Record<string, PlanSetting>>(PLANS_PATH)
  const merged: Record<string, PlanSetting> = { ...SUBSCRIPTION_PLANS }
  if (saved) {
    for (const [key, value] of Object.entries(saved)) {
      if (!merged[key]) continue
      merged[key] = {
        amount: Number(value.amount) || merged[key].amount,
        days: Number(value.days) || merged[key].days,
        label: value.label || merged[key].label,
        offer: value.offer == null ? null : Number(value.offer),
      }
    }
  }
  return merged
}

export async function savePlans(plans: Record<string, PlanSetting>): Promise<void> {
  const current = await getPlans()
  const next: Record<string, PlanSetting> = { ...current }
  for (const [key, value] of Object.entries(plans)) {
    if (!next[key]) continue
    next[key] = {
      amount: Number(value.amount) || next[key].amount,
      days: Number(value.days) || next[key].days,
      label: value.label || next[key].label,
      offer: value.offer == null ? null : Number(value.offer) || null,
    }
  }
  await writeJson(PLANS_PATH, next)
}

const CUSTOM_CHANNELS_PATH = 'channels/custom.json'

export async function getCustomChannels(): Promise<any[]> {
  const channels = await readJson<any[]>(CUSTOM_CHANNELS_PATH)
  return Array.isArray(channels) ? channels : []
}

export async function saveCustomChannels(channels: any[]): Promise<void> {
  await writeJson(CUSTOM_CHANNELS_PATH, channels)
}

function blobToken(): string {
  const token = process.env.BLOB_READ_WRITE_TOKEN
  if (!token) throw new Error('Storage is not configured (BLOB_READ_WRITE_TOKEN)')
  return token
}

function userPath(email: string): string {
  return `${USERS_PREFIX}${encodeURIComponent(email)}.json`
}

function subPath(email: string): string {
  return `${SUBS_PREFIX}${encodeURIComponent(email)}.json`
}

export function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase()
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function publicUser(user: AccountUser): PublicUser {
  return { uid: user.uid, email: user.email, name: user.name, createdAt: user.createdAt }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex')
}

export async function readJson<T>(pathname: string): Promise<T | null> {
  try {
    const meta = await head(pathname, { token: blobToken() })
    const result = await get(meta.url, { access: 'private', token: blobToken(), useCache: false })
    if (!result) return null
    const text = await new Response(result.stream).text()
    return text ? (JSON.parse(text) as T) : null
  } catch (e: any) {
    if (
      e?.constructor?.name === 'BlobNotFoundError'
      || e?.name === 'BlobNotFoundError'
      || e?.statusCode === 404
      || /does not exist|not found/i.test(String(e?.message || ''))
    ) {
      return null
    }
    throw e
  }
}

export async function writeJson(pathname: string, value: unknown): Promise<void> {
  await put(pathname, JSON.stringify(value), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 60,
    token: blobToken(),
  })
}

export async function deleteJson(pathname: string): Promise<void> {
  try {
    await del(pathname, { token: blobToken() })
  } catch {
    // ignore missing blobs
  }
}

export async function createUser(email: string, password: string, name = ''): Promise<AccountUser> {
  const normalized = normalizeEmail(email)
  if (!isValidEmail(normalized)) throw new Error('Enter a valid email address')
  if (!password || password.length < 6) throw new Error('Password must be at least 6 characters')

  const existing = await readJson<AccountUser>(userPath(normalized))
  if (existing) throw new Error('An account with this email already exists')

  const salt = crypto.randomBytes(16).toString('hex')
  const user: AccountUser = {
    uid: crypto.randomUUID(),
    email: normalized,
    name: String(name || '').trim(),
    salt,
    passwordHash: hashPassword(password, salt),
    createdAt: Date.now(),
    role: 'user',
  }
  await writeJson(userPath(normalized), user)
  return user
}

export async function getUser(email: string): Promise<AccountUser | null> {
  return readJson<AccountUser>(userPath(normalizeEmail(email)))
}

export async function verifyUser(email: string, password: string): Promise<AccountUser | null> {  const user = await readJson<AccountUser>(userPath(normalizeEmail(email)))
  if (!user) return null
  const expected = Buffer.from(user.passwordHash, 'hex')
  const actual = Buffer.from(hashPassword(password, user.salt), 'hex')
  if (expected.length !== actual.length) return null
  if (!crypto.timingSafeEqual(expected, actual)) return null
  return user
}

function authSecret(): string {
  const secret = process.env.AUTH_SECRET
  if (secret) return secret
  if (process.env.NODE_ENV !== 'production') return 'winga-dev-secret-change-me'
  throw new Error('AUTH_SECRET is not configured')
}

export function signToken(user: AccountUser): string {
  const secret = authSecret()
  const payload = Buffer.from(JSON.stringify({
    uid: user.uid,
    email: user.email,
    exp: Date.now() + 30 * 86400000,
  })).toString('base64url')
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url')
  return `${payload}.${signature}`
}

export function verifyToken(token: string): { uid: string; email: string; exp: number } | null {
  if (!token) return null
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  let secret = ''
  try {
    secret = authSecret()
  } catch {
    return null
  }
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url')
  if (signature.length !== expected.length) return null
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'))
    if (!data?.exp || data.exp < Date.now()) return null
    return data
  } catch {
    return null
  }
}

export function bearerToken(headers: any): string {
  const raw = headers?.authorization || headers?.Authorization || ''
  return typeof raw === 'string' && raw.startsWith('Bearer ') ? raw.slice(7) : ''
}

export async function getSubscription(email: string): Promise<AccountSubscription | null> {
  return readJson<AccountSubscription>(subPath(normalizeEmail(email)))
}

export async function saveSubscription(email: string, sub: AccountSubscription): Promise<void> {
  await writeJson(subPath(normalizeEmail(email)), { ...sub, email: normalizeEmail(email) })
}

export async function activateSubscriptionForEmail(
  email: string,
  options: { plan: string; amount: number; days: number; phone?: string; orderId?: string; manual?: boolean; note?: string },
): Promise<AccountSubscription> {
  const normalized = normalizeEmail(email)
  const user = await getUser(normalized)
  if (!user) throw new Error('Account not found')

  const existing = await getSubscription(normalized)
  const now = Date.now()
  const base = existing && existing.expiresAt > now
    ? existing.expiresAt
    : existing?.previousExpiresAt && existing.previousExpiresAt > now
      ? existing.previousExpiresAt
      : now
  const subscription: AccountSubscription = {
    email: normalized,
    plan: options.plan,
    phone: options.phone || existing?.phone || '',
    orderId: options.orderId || `admin_${now}_${crypto.randomBytes(3).toString('hex')}`,
    amount: options.amount,
    startedAt: existing?.startedAt || now,
    expiresAt: base + options.days * 86400000,
    status: 'SUCCESS',
    updatedAt: now,
    ...(options.manual ? { manual: true } : {}),
    ...(options.note ? { note: options.note } : {}),
  }
  await saveSubscription(normalized, subscription)
  return subscription
}

export async function deactivateSubscription(email: string): Promise<void> {
  const normalized = normalizeEmail(email)
  const existing = await getSubscription(normalized)
  if (!existing) return
  await saveSubscription(normalized, {
    ...existing,
    expiresAt: Date.now(),
    status: 'CANCELLED',
    updatedAt: Date.now(),
  })
}

export async function saveOrder(orderId: string, order: Record<string, unknown>): Promise<void> {
  await writeJson(`${ORDERS_PREFIX}${orderId}.json`, order)
}

export async function getOrder(orderId: string): Promise<any | null> {
  return readJson<any>(`${ORDERS_PREFIX}${orderId}.json`)
}

const PENDING_ORDER_PREFIX = 'pending-orders/'

export interface PendingOrderPointer {
  email?: string
  orderId: string
  plan: string
  phone?: string
  amount?: number
  network?: string
  demo?: boolean
  createdAt?: number
  submittedAt?: number
  updatedAt?: number
}

function pendingOrderPath(email: string): string {
  return `${PENDING_ORDER_PREFIX}${encodeURIComponent(normalizeEmail(email))}.json`
}

export async function getPendingOrder(email: string): Promise<PendingOrderPointer | null> {
  try {
    return await readJson<PendingOrderPointer>(pendingOrderPath(email))
  } catch {
    return null
  }
}

export async function savePendingOrder(email: string, pointer: PendingOrderPointer): Promise<void> {
  await writeJson(pendingOrderPath(email), { ...pointer, email: normalizeEmail(email), updatedAt: Date.now() })
}

export async function clearPendingOrder(email: string): Promise<void> {
  try {
    await deleteJson(pendingOrderPath(email))
  } catch {
    // ignore
  }
}

async function listAll(prefix: string): Promise<{ pathname: string }[]> {
  const blobs: { pathname: string }[] = []
  let cursor: string | undefined
  do {
    const page = await list({ prefix, cursor, limit: 1000, token: blobToken() })
    blobs.push(...page.blobs)
    cursor = page.cursor
  } while (cursor)
  return blobs
}

export interface AdminAccount extends PublicUser {
  subscription: AccountSubscription | null
  active: boolean
  banned: boolean
}

export async function listAccounts(): Promise<AdminAccount[]> {
  const [userBlobs, subBlobs] = await Promise.all([listAll(USERS_PREFIX), listAll(SUBS_PREFIX)])

  const subscriptions = new Map<string, AccountSubscription>()
  for (const blob of subBlobs) {
    const sub = await readJson<AccountSubscription>(blob.pathname)
    if (sub && (sub as any).email) subscriptions.set((sub as any).email, sub)
  }

  const accounts: AdminAccount[] = []
  for (const blob of userBlobs) {
    const user = await readJson<AccountUser>(blob.pathname)
    if (!user) continue
    const subscription = subscriptions.get(user.email) || null
    accounts.push({
      ...publicUser(user),
      subscription,
      active: !!subscription && subscription.expiresAt > Date.now(),
      banned: !!user.banned,
    })
  }
  accounts.sort((a, b) => b.createdAt - a.createdAt)
  return accounts
}

export async function setUserBanned(email: string, banned: boolean): Promise<AccountUser> {
  const normalized = normalizeEmail(email)
  const user = await getUser(normalized)
  if (!user) throw new Error('Account not found')
  user.banned = banned
  await writeJson(userPath(normalized), user)
  return user
}
