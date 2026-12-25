import { useEffect, useRef, useState } from 'react'
import { Check, Clock, Crown, Loader2, Lock, Smartphone, X } from 'lucide-react'
import {
  PLANS,
  formatTZS,
  normalizePhone,
  saveSubscription,
  createSubscriptionOrder,
  checkSubscriptionOrder,
  type ActiveSubscription,
  type PlanId,
} from '../lib/subscription'
import { fetchMe } from '../lib/account'

interface Props {
  open: boolean
  onClose: () => void
  onSubscribed: (sub: ActiveSubscription) => void
  channelName?: string
}

type Stage = 'form' | 'pending' | 'awaiting' | 'success'

export default function SubscriptionModal({ open, onClose, onSubscribed, channelName }: Props) {
  const [plan, setPlan] = useState<PlanId>('week')
  const [phone, setPhone] = useState('')
  const [stage, setStage] = useState<Stage>('form')
  const [orderId, setOrderId] = useState<string | null>(null)
  const [demo, setDemo] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const subscribedRef = useRef(onSubscribed)
  useEffect(() => { subscribedRef.current = onSubscribed }, [onSubscribed])

  const selectedPlan = PLANS.find((p) => p.id === plan) ?? PLANS[1]

  function closeModal() {
    if (stage === 'pending' && loading) return
    setStage('form'); setOrderId(null); setDemo(false); setError(''); setLoading(false); onClose()
  }

  useEffect(() => {
    if (stage !== 'pending' || !orderId) return
    let cancelled = false; let attempts = 0; let timer = 0
    const tick = async () => {
      if (cancelled) return
      attempts += 1
      const result = await checkSubscriptionOrder(orderId, plan)
      if (cancelled) return
      if (result.ok && result.pendingApproval) { setStage('awaiting'); return }
      if (result.ok && result.paid) {
        const sub: ActiveSubscription = {
          plan, phone: normalizePhone(phone) || phone, orderId,
          startedAt: Date.now(),
          expiresAt: result.expiresAt || Date.now() + selectedPlan.days * 86400000,
        }
        saveSubscription(sub); setStage('success'); subscribedRef.current(sub); return
      }
      if (attempts >= 45) {
        setError('Payment was not confirmed. If you approved it on your phone, wait a moment and try again.')
        setStage('form'); return
      }
      timer = window.setTimeout(tick, 4000)
    }
    timer = window.setTimeout(tick, demo ? 2500 : 3500)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [stage, orderId, plan, phone, demo, selectedPlan.days])

  if (!open) return null

  async function handlePay() {
    setError('')
    const msisdn = normalizePhone(phone)
    if (!msisdn) { setError('Enter a valid Tanzanian number, e.g. 0712 345 678'); return }
    setLoading(true)
    try {
      const order = await createSubscriptionOrder(plan, msisdn)
      if (!order.orderId) throw new Error('Payment service did not return an order id')
      setOrderId(order.orderId); setDemo(!!order.demo); setStage('pending')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally { setLoading(false) }
  }

  async function handleCheckApproval() {
    setLoading(true); setError('')
    try {
      const me = await fetchMe()
      const sub = me?.subscription
      if (sub && sub.expiresAt > Date.now()) {
        const active: ActiveSubscription = {
          plan: sub.plan as PlanId, phone: sub.phone, orderId: sub.orderId,
          startedAt: sub.startedAt, expiresAt: sub.expiresAt,
        }
        saveSubscription(active); setStage('success'); subscribedRef.current(active)
      } else { setError('Not approved yet. Please wait for the admin to confirm your payment.') }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#05070D]/80 p-4" style={{ fontFamily: 'Poppins, sans-serif' }} role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && stage !== 'pending') closeModal() }}>
      <div className="w-full max-w-lg rounded-3xl border border-[#FFD400]/25 bg-[#0A0E16] text-white overflow-y-auto" style={{ boxShadow: '0 0 32px rgba(255,212,0,.12), 0 12px 48px rgba(0,0,0,.5)', maxHeight: '90vh' }}>
        {/* Header */}
        <div className="flex items-start justify-between gap-4 p-6 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFD400]/10">
              <Crown size={22} className="text-[#FFD400]" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white" style={{ fontWeight: 800 }}>Premium Subscription</h2>
              <p className="mt-0.5 text-xs text-[#8893A5] font-medium">
                {channelName ? `Unlock "${channelName}" and every premium channel.` : 'Unlock every premium channel on Kitonga TV.'}
              </p>
            </div>
          </div>
          <button onClick={closeModal} disabled={stage === 'pending' && loading} className="rounded-lg p-1.5 text-[#8893A5] hover:bg-[#131A2B] hover:text-white transition-colors disabled:opacity-40" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {stage === 'form' && (
          <div className="px-6 pb-6">
            {/* Pricing Cards */}
            <div className="grid grid-cols-3 gap-3">
              {PLANS.map((option) => {
                const selected = plan === option.id
                const isPopular = option.id === 'week'
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setPlan(option.id)}
                    className={`relative rounded-2xl border p-4 text-left transition-all ${
                      selected ? 'border-[#FFD400] bg-[#FFD400]/5' : 'border-[#1A2235] bg-[#0D1220] hover:border-[#2A3550]'
                    }`}
                    style={selected ? { boxShadow: '0 0 16px rgba(255,212,0,.1)' } : undefined}
                  >
                    {isPopular && (
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-[#FFD400] px-2.5 py-0.5 text-[8px] font-bold text-[#05070D] whitespace-nowrap">MOST POPULAR</span>
                    )}
                    {selected && (
                      <span className="absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#FFD400]">
                        <Check size={12} className="text-[#05070D]" strokeWidth={3} />
                      </span>
                    )}
                    <span className="block text-[11px font-semibold text-[#8893A5]">{option.label}</span>
                    <span className="mt-1.5 block text-lg font-extrabold text-white">{formatTZS(option.price)}</span>
                    <span className="mt-1 block text-[10px] leading-tight text-[#8893A5]">{option.blurb}</span>
                  </button>
                )
              })}
            </div>

            {/* Mobile Money Input */}
            <div className="mt-6">
              <label className="mb-1.5 block text-xs font-semibold text-[#8893A5]">Mobile money number</label>
              <div className="flex items-center gap-2.5 rounded-xl border border-[#1A2235] bg-[#0D1220] px-4 py-3 transition-colors focus-within:border-[#FFD400]">
                <Smartphone size={18} className="text-[#8893A5] flex-shrink-0" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0712 345 678"
                  className="w-full bg-transparent text-sm text-white outline-none placeholder-[#8893A5]"
                  autoComplete="tel"
                />
              </div>
              <p className="mt-2.5 text-[11px] text-[#8893A5] leading-relaxed">
                Works with M-Pesa, Airtel Money and Tigo Pesa. You will approve the payment with a USSD prompt on your phone.
              </p>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-[#FF3038]/30 bg-[#FF3038]/10 p-3 text-xs text-[#FF6B72]">{error}</div>
            )}

            {/* Pay Button */}
            <button
              onClick={handlePay}
              disabled={loading}
              className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#FFD400] py-3.5 text-sm font-bold text-[#05070D] transition-all hover:brightness-110 disabled:opacity-60"
              style={{ boxShadow: '0 4px 20px rgba(255,212,0,.25)' }}
            >
              {loading ? <Loader2 size={18} className="animate-spin" /> : <Lock size={16} />}
              {loading ? 'Processing...' : 'Secure mobile money payment'}
            </button>
            <p className="mt-3 text-center text-[10px] text-[#8893A5]">
              You are paying {formatTZS(selectedPlan.price)} for {selectedPlan.label}. Premium unlocks all channels.
            </p>
          </div>
        )}

        {stage === 'pending' && (
          <div className="px-6 py-10 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#FFD400]/30 bg-[#FFD400]/5">
              <Loader2 size={28} className="animate-spin text-[#FFD400]" />
            </div>
            <h3 className="mt-5 text-lg font-bold text-white">Check your phone</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[#8893A5]">
              Approve the {formatTZS(selectedPlan.price)} payment prompt on {normalizePhone(phone) || phone} to complete your {selectedPlan.label} subscription.
            </p>
            {demo && <p className="mt-3 text-xs text-[#FFD400]">Demo mode: payment will be recorded for admin approval.</p>}
            {orderId && <p className="mt-3 text-[10px] font-mono text-[#8893A5]/60">Order: {orderId}</p>}
            <button onClick={() => { setStage('form'); setOrderId(null) }} disabled={loading} className="mt-6 text-xs text-[#8893A5] underline hover:text-white disabled:opacity-40">
              Cancel
            </button>
          </div>
        )}

        {stage === 'awaiting' && (
          <div className="px-6 py-10 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#FFD400]/30 bg-[#FFD400]/5 text-[#FFD400]">
              <Clock size={28} />
            </div>
            <h3 className="mt-5 text-lg font-bold text-white">Waiting for admin approval</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[#8893A5]">
              Your payment has been received. The admin will confirm your {selectedPlan.label} subscription before access is unlocked.
            </p>
            {orderId && <p className="mt-3 text-[10px] font-mono text-[#8893A5]/60">Order: {orderId}</p>}
            {error && <div className="mt-4 rounded-xl border border-[#FF3038]/30 bg-[#FF3038]/10 p-3 text-xs text-[#FF6B72]">{error}</div>}
            <div className="mt-6 flex items-center justify-center gap-3">
              <button onClick={handleCheckApproval} disabled={loading} className="rounded-xl bg-[#FFD400] px-5 py-2.5 text-sm font-bold text-[#05070D] hover:brightness-110 disabled:opacity-60">
                {loading ? 'Checking...' : 'Check approval'}
              </button>
              <button onClick={closeModal} className="rounded-xl bg-[#131A2B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A2235]">
                Close
              </button>
            </div>
          </div>
        )}

        {stage === 'success' && (
          <div className="px-6 py-10 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#22C55E]/15 text-[#22C55E]">
              <Check size={30} />
            </div>
            <h3 className="mt-5 text-lg font-bold text-white">Subscription active</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[#8893A5]">
              Your {selectedPlan.label} plan is now active. Enjoy all premium channels.
            </p>
            <button onClick={closeModal} className="mt-6 rounded-xl bg-[#FFD400] px-6 py-3 text-sm font-bold text-[#05070D] hover:brightness-110" style={{ boxShadow: '0 4px 20px rgba(255,212,0,.25)' }}>
              Start watching
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
