import { useEffect, useRef, useState } from 'react'
import { Check, Clock, Loader2, ShieldCheck, Smartphone, X } from 'lucide-react'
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
  useEffect(() => {
    subscribedRef.current = onSubscribed
  }, [onSubscribed])

  const selectedPlan = PLANS.find((p) => p.id === plan) ?? PLANS[1]

  function closeModal() {
    setStage('form')
    setOrderId(null)
    setDemo(false)
    setError('')
    setLoading(false)
    onClose()
  }

  useEffect(() => {
    if (stage !== 'pending' || !orderId) return
    let cancelled = false
    let attempts = 0
    let timer = 0

    const tick = async () => {
      if (cancelled) return
      attempts += 1
      const result = await checkSubscriptionOrder(orderId, plan)
      if (cancelled) return
      if (result.ok && result.pendingApproval) {
        setStage('awaiting')
        return
      }
      if (result.ok && result.paid) {
        const sub: ActiveSubscription = {
          plan,
          phone: normalizePhone(phone) || phone,
          orderId,
          startedAt: Date.now(),
          expiresAt: result.expiresAt || Date.now() + selectedPlan.days * 86400000,
        }
        saveSubscription(sub)
        setStage('success')
        subscribedRef.current(sub)
        return
      }
      if (attempts >= 45) {
        setError('Payment was not confirmed. If you approved it on your phone, wait a moment and try again.')
        setStage('form')
        return
      }
      timer = window.setTimeout(tick, 4000)
    }

    timer = window.setTimeout(tick, demo ? 2500 : 3500)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [stage, orderId, plan, phone, demo, selectedPlan.days])

  if (!open) return null

  async function handlePay() {
    setError('')
    const msisdn = normalizePhone(phone)
    if (!msisdn) {
      setError('Enter a valid Tanzanian number, e.g. 0712 345 678')
      return
    }
    setLoading(true)
    try {
      const order = await createSubscriptionOrder(plan, msisdn)
      if (!order.orderId) throw new Error('Payment service did not return an order id')
      setOrderId(order.orderId)
      setDemo(!!order.demo)
      setStage('pending')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function handleCheckApproval() {
    setLoading(true)
    setError('')
    try {
      const me = await fetchMe()
      const sub = me?.subscription
      if (sub && sub.expiresAt > Date.now()) {
        const active: ActiveSubscription = {
          plan: sub.plan as PlanId,
          phone: sub.phone,
          orderId: sub.orderId,
          startedAt: sub.startedAt,
          expiresAt: sub.expiresAt,
        }
        saveSubscription(active)
        setStage('success')
        subscribedRef.current(active)
      } else {
        setError('Not approved yet. Please wait for the admin to confirm your payment.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0d0e11]/70 p-4" style={{ fontFamily: 'Poppins, sans-serif' }} role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-3xl border border-[#2a2b30] bg-[#1b1c20] text-[#1A1A2E] shadow-2xl" style={{ boxShadow: '0 12px 48px rgba(15,44,77,.25)' }}>
        <div className="flex items-start justify-between gap-4 border-b border-[#2a2b30] p-5">
          <div>
            <h2 className="text-xl font-extrabold text-[#f7f5f2]" style={{ fontWeight: 800 }}>
              <span className="text-[#e5573f] bg-[#0d0e11] px-1.5 rounded-lg">PREMIUM</span> Subscription
            </h2>
            <p className="mt-1 text-xs text-[#92939a] font-medium">
              {channelName ? `Unlock "${channelName}" and every premium channel.` : 'Unlock every premium channel on Kitonga TV.'}
            </p>
          </div>
          <button onClick={closeModal} className="rounded-lg p-1.5 text-[#92939a] hover:bg-[#151619] hover:text-[#f7f5f2] transition-colors" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {stage === 'form' && (
          <div className="p-5">
            <div className="grid grid-cols-3 gap-2">
              {PLANS.map((option) => {
                const selected = plan === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setPlan(option.id)}
                    className={`rounded-2xl border p-4 text-left transition-all ${
                      selected ? 'border-[#e5573f] bg-[rgba(229,87,63,.1)] shadow-md' : 'border-[#2a2b30] bg-[#1b1c20] hover:border-[#3a3b40]'
                    }`}
                  >
                    <span className="block text-[11px] font-semibold text-[#92939a]">{option.label}</span>
                    <span className="mt-1 block text-lg font-extrabold text-[#f7f5f2]">{formatTZS(option.price)}</span>
                    <span className="mt-0.5 block text-[10px] leading-tight text-[#9CA3AF]">{option.blurb}</span>
                  </button>
                )
              })}
            </div>

            <div className="mt-5">
              <label className="mb-1 block text-xs font-semibold text-gray-400">Mobile money number</label>
              <div className="flex items-center gap-2 rounded-xl border border-[#2a2b30] bg-[#151619] px-3 py-2.5 focus-within:border-[#e5573f]">
                <Smartphone size={16} className="text-[#9CA3AF]" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0712 345 678"
                  className="w-full bg-transparent text-sm text-[#1A1A2E] outline-none placeholder-[#9CA3AF]"
                  autoComplete="tel"
                />
              </div>
              <p className="mt-2 text-[11px] text-gray-500">
                Works with M-Pesa, Airtel Money and Tigo Pesa. You will approve the payment with a USSD prompt on your phone.
              </p>
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-red-700 bg-red-900/40 p-3 text-xs text-red-300">{error}</div>
            )}

            <button
              onClick={handlePay}
              disabled={loading}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5573f] py-3 text-sm font-bold text-[#f7f5f2] transition-all hover:bg-[#f0634a] disabled:opacity-60"
              style={{ boxShadow: '0 4px 16px rgba(255,210,0,.3)' }}
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
              {loading ? 'Starting payment...' : `Pay ${formatTZS(selectedPlan.price)} for ${selectedPlan.label}`}
            </button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-gray-500">
              <ShieldCheck size={12} /> Secure mobile money payment. Subscription unlocks all premium channels.
            </p>
          </div>
        )}

        {stage === 'pending' && (
          <div className="p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-red-500/40 bg-red-500/10">
              <Loader2 size={26} className="animate-spin text-red-400" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-[#f7f5f2]">Check your phone</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[#92939a]">
              Approve the {formatTZS(selectedPlan.price)} payment prompt on {normalizePhone(phone) || phone} to complete your {selectedPlan.label} payment.
            </p>
            {demo && <p className="mt-3 text-xs text-yellow-400">Demo mode: payment will be recorded for admin approval.</p>}
            {orderId && <p className="mt-3 text-[10px] font-mono text-gray-600">Order: {orderId}</p>}
            <button onClick={() => { setStage('form'); setOrderId(null) }} className="mt-6 text-xs text-gray-400 underline hover:text-white">
              Cancel
            </button>
          </div>
        )}

        {stage === 'awaiting' && (
          <div className="p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-yellow-500/40 bg-yellow-500/10 text-yellow-400">
              <Clock size={26} />
            </div>
            <h3 className="mt-4 text-lg font-bold text-[#f7f5f2]">Waiting for admin approval</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[#92939a]">
              Your payment has been received. The admin will confirm your {selectedPlan.label} subscription before access is unlocked.
            </p>
            {orderId && <p className="mt-3 text-[10px] font-mono text-gray-600">Order: {orderId}</p>}
            {error && (
              <div className="mt-4 rounded-lg border border-red-700 bg-red-900/40 p-3 text-xs text-red-300">{error}</div>
            )}
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                onClick={handleCheckApproval}
                disabled={loading}
                className="rounded-xl bg-[#e5573f] px-4 py-2 text-sm font-bold text-[#f7f5f2] hover:bg-[#f0634a] disabled:opacity-60"
              >
                {loading ? 'Checking...' : 'Check approval'}
              </button>
              <button onClick={closeModal} className="rounded-xl bg-[#1b1c20] px-4 py-2 text-sm font-semibold text-[#f7f5f2] hover:bg-[#0d0e11]2C4D]">
                Close
              </button>
            </div>
          </div>
        )}

        {stage === 'success' && (
          <div className="p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-600/20 text-green-400">
              <Check size={28} />
            </div>
            <h3 className="mt-4 text-lg font-bold text-[#f7f5f2]">Subscription active</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[#92939a]">
              Your {selectedPlan.label} plan is now active. Enjoy all premium channels.
            </p>
            <button onClick={closeModal} className="mt-6 rounded-xl bg-[#e5573f] px-5 py-2.5 text-sm font-bold text-[#f7f5f2] hover:bg-[#f0634a]">
              Start watching
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
