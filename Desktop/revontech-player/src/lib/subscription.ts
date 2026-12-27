import { getAuthToken } from './account'

export type PlanId = 'day' | 'week' | 'month'

export interface SubscriptionPlan {
  id: PlanId
  label: string
  price: number
  days: number
  blurb: string
}

export const PLANS: SubscriptionPlan[] = [
  { id: 'day', label: '1 Day', price: 1000, days: 1, blurb: 'Perfect for match day' },
  { id: 'week', label: '1 Week', price: 3000, days: 7, blurb: 'Best value for a week' },
  { id: 'month', label: '1 Month', price: 5000, days: 30, blurb: 'Watch all month long' },
]

export interface LivePlan {
  id: PlanId
  label: string
  amount: number
  days: number
  offer: number | null
  price: number
}

export async function fetchLivePlans(): Promise<LivePlan[] | null> {
  try {
    const res = await fetch('/api/subscriptions/plans', { cache: 'no-store' })
    if (!res.ok) return null
    const data = await res.json()
    if (!data?.ok || !Array.isArray(data.plans)) return null
    return data.plans
      .filter((p: any) => p && typeof p.id === 'string')
      .map((p: any) => ({
        id: p.id as PlanId,
        label: String(p.label || p.id),
        amount: Number(p.amount) || 0,
        days: Number(p.days) || 0,
        offer: p.offer == null ? null : Number(p.offer),
        price: Number(p.price) || Number(p.offer) || Number(p.amount) || 0,
      }))
  } catch {
    return null
  }
}

const STORAGE_KEY = 'kitonga_subscription'

export interface ActiveSubscription {
  plan: PlanId
  phone: string
  orderId: string
  startedAt: number
  expiresAt: number
}

export interface CreateOrderResult {
  ok: boolean
  orderId?: string
  amount?: number
  demo?: boolean
  message?: string
  error?: string
}

export interface PendingOrderInfo {
  orderId: string
  plan: PlanId
  phone?: string
  amount?: number
  network?: string
  createdAt?: number
}

export interface OrderStatusResult {
  ok: boolean
  paid: boolean
  pendingApproval?: boolean
  processing?: boolean
  failed?: boolean
  status?: string
  expiresAt?: number
  error?: string
  orderId?: string
  plan?: PlanId
  phone?: string
  amount?: number
  pendingOrder?: PendingOrderInfo
  subscription?: {
    plan?: string
    phone?: string
    orderId?: string
    startedAt?: number
    expiresAt?: number
    status?: string
    amount?: number
  }
}

export function formatTZS(amount: number): string {
  return `TZS ${amount.toLocaleString('en-US')}`
}

export function normalizePhone(input: string): string | null {
  const digits = (input || '').replace(/\D/g, '')
  let msisdn = digits
  if (msisdn.startsWith('0') && msisdn.length === 10) msisdn = `255${msisdn.slice(1)}`
  else if (msisdn.length === 9) msisdn = `255${msisdn}`
  if (msisdn.startsWith('255') && msisdn.length === 12) return msisdn
  return null
}

export function getSubscription(): ActiveSubscription | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const sub = JSON.parse(raw) as ActiveSubscription
    if (!sub || !sub.expiresAt || sub.expiresAt <= Date.now()) {
      localStorage.removeItem(STORAGE_KEY)
      return null
    }
    return sub
  } catch {
    return null
  }
}

export function isSubscribed(): boolean {
  return getSubscription() !== null
}

export function saveSubscription(sub: ActiveSubscription): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sub))
  } catch {
    // ignore storage failures
  }
}

export function clearSubscription(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

export function subscriptionDaysLeft(sub: ActiveSubscription): number {
  return Math.max(0, Math.ceil((sub.expiresAt - Date.now()) / 86400000))
}

export async function createSubscriptionOrder(plan: PlanId, phone: string, network?: string): Promise<CreateOrderResult> {
  const res = await fetch('/api/subscriptions/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getAuthToken() || ''}`,
    },
    body: JSON.stringify({ plan, phone, network }),
  })
  const data = (await res.json().catch(() => ({}))) as CreateOrderResult
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Payment service returned HTTP ${res.status}`)
  }
  return data
}

export async function checkSubscriptionOrder(orderId: string, plan: PlanId, submitForReview = false): Promise<OrderStatusResult> {
  const res = await fetch('/api/subscriptions/status', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getAuthToken() || ''}`,
    },
    body: JSON.stringify({ orderId, plan, ...(submitForReview ? { submitForReview: true } : {}) }),
  })
  return (await res.json().catch(() => ({ ok: false, paid: false }))) as OrderStatusResult
}

export async function syncSubscriptionStatus(): Promise<OrderStatusResult> {
  const res = await fetch('/api/subscriptions/status', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getAuthToken() || ''}`,
    },
    body: JSON.stringify({ sync: true }),
  })
  return (await res.json().catch(() => ({ ok: false, paid: false }))) as OrderStatusResult
}
