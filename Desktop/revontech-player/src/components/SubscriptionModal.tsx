import { useEffect, useRef, useState } from 'react'
import { Check, Clock, Crown, Loader2, Lock, Smartphone, X } from 'lucide-react'
import {
  PLANS,
  fetchLivePlans,
  formatTZS,
  normalizePhone,
  saveSubscription,
  createSubscriptionOrder,
  checkSubscriptionOrder,
  syncSubscriptionStatus,
  type ActiveSubscription,
  type PlanId,
  type LivePlan,
} from '../lib/subscription'
import type { AccountSubscription } from '../lib/account'

interface Props {
  open: boolean
  onClose: () => void
  onSubscribed: (sub: ActiveSubscription) => void
  channelName?: string
  currentSubscription?: AccountSubscription | null
}

function isPlanId(value: unknown): value is PlanId {
  return value === 'day' || value === 'week' || value === 'month'
}

type Stage = 'form' | 'pending' | 'awaiting' | 'success'
type NetworkId = 'mpesa' | 'airtel' | 'tigo' | 'halotel'

const NETWORKS: { id: NetworkId; label: string; color: string; logo: string }[] = [
  { id: 'mpesa', label: 'M-Pesa', color: '#22C55E', logo: '/payment-logos/mpesa.svg' },
  { id: 'airtel', label: 'Airtel Money', color: '#EF4444', logo: '/payment-logos/airtel.svg' },
  { id: 'tigo', label: 'Tigo Pesa', color: '#0066CC', logo: '/payment-logos/mixx.svg' },
  { id: 'halotel', label: 'Halotel', color: '#FF6600', logo: '/payment-logos/halotel.png' },
]

export default function SubscriptionModal({ open, onClose, onSubscribed, channelName, currentSubscription }: Props) {
  const [plan, setPlan] = useState<PlanId>('week')
  const [network, setNetwork] = useState<NetworkId | null>(null)
  const [phone, setPhone] = useState('')
  const [stage, setStage] = useState<Stage>('form')
  const [orderId, setOrderId] = useState<string | null>(null)
  const [demo, setDemo] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [slow, setSlow] = useState(false)
  const [livePlans, setLivePlans] = useState<LivePlan[] | null>(null)
  const subscribedRef = useRef(onSubscribed)
  useEffect(() => { subscribedRef.current = onSubscribed }, [onSubscribed])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    fetchLivePlans().then((plans) => {
      if (!cancelled && plans && plans.length) setLivePlans(plans)
    })
    return () => { cancelled = true }
  }, [open])

  const displayPlans: LivePlan[] = livePlans ?? PLANS.map((p) => ({ id: p.id, label: p.label, amount: p.price, days: p.days, offer: null, price: p.price }))
  const selectedPlan = displayPlans.find((p) => p.id === plan) ?? displayPlans[1] ?? displayPlans[0]
  const selectedNetwork = NETWORKS.find((n) => n.id === network)

  function applySuccess(planId: PlanId, phoneVal: string, orderIdVal: string, expiresAtVal: number, startedAtVal?: number) {
    const sub: ActiveSubscription = {
      plan: planId,
      phone: normalizePhone(phoneVal) || phoneVal,
      orderId: orderIdVal || 'active',
      startedAt: startedAtVal || Date.now(),
      expiresAt: expiresAtVal,
    }
    saveSubscription(sub)
    setPlan(planId)
    setOrderId(orderIdVal || null)
    setStage('success')
    subscribedRef.current(sub)
  }

  const nextUpgrade: { id: PlanId; label: string } | null = plan === 'day'
    ? { id: 'week', label: 'Week' }
    : plan === 'week'
      ? { id: 'month', label: 'Month' }
      : null

  function startUpgrade(target: PlanId) {
    setPlan(target)
    setOrderId(null)
    setDemo(false)
    setError('')
    setSlow(false)
    setLoading(false)
    setStage('form')
  }

  function closeModal() {
    if (stage === 'pending' && loading) return
    setStage('form'); setOrderId(null); setDemo(false); setError(''); setLoading(false); setNetwork(null); setPhone(''); setSlow(false); onClose()
  }

  useEffect(() => {
    if (!open) return
    const currentActive = !!currentSubscription && currentSubscription.status === 'SUCCESS' && currentSubscription.expiresAt > Date.now()
    if (currentActive) {
      const currentPlan = isPlanId(currentSubscription!.plan) ? currentSubscription!.plan : null
      if (currentPlan === 'day') setPlan('week')
      else if (currentPlan === 'week' || currentPlan === 'month') setPlan('month')
      return
    }
    let cancelled = false
    syncSubscriptionStatus().then((result) => {
      if (cancelled || !result || !result.ok) return
      if (result.paid && result.expiresAt) {
        const nextPlan: PlanId = isPlanId(result.plan)
          ? result.plan
          : isPlanId(result.subscription?.plan)
            ? result.subscription!.plan as PlanId
            : plan
        applySuccess(
          nextPlan,
          result.phone || result.subscription?.phone || phone || '',
          result.orderId || result.subscription?.orderId || 'active',
          result.expiresAt,
          result.subscription?.startedAt,
        )
        return
      }
      if (result.pendingApproval) {
        if (isPlanId(result.plan)) setPlan(result.plan)
        if (result.orderId) setOrderId(result.orderId)
        if (result.phone) setPhone(result.phone)
        setError('')
        setStage('awaiting')
        return
      }
      if (result.processing && result.pendingOrder) {
        const info = result.pendingOrder
        if (isPlanId(info.plan)) setPlan(info.plan)
        setOrderId(info.orderId)
        if (info.phone) setPhone(info.phone)
        setDemo(info.orderId.startsWith('demo_'))
        setError('')
        setSlow(false)
        setStage('pending')
      }
    }).catch(() => {})
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open || stage !== 'awaiting' || !currentSubscription) return
    if (currentSubscription.status === 'SUCCESS' && currentSubscription.expiresAt > Date.now()) {
      const nextPlan: PlanId = isPlanId(currentSubscription.plan) ? currentSubscription.plan : plan
      applySuccess(
        nextPlan,
        currentSubscription.phone || phone,
        currentSubscription.orderId || orderId || 'active',
        currentSubscription.expiresAt,
        currentSubscription.startedAt,
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stage, currentSubscription?.status, currentSubscription?.expiresAt])

  useEffect(() => {
    if (stage !== 'pending' || !orderId) return
    let cancelled = false; let attempts = 0; let timer = 0; let autoSubmitted = false
    const succeed = (expiresAt?: number) => {
      applySuccess(plan, phone, orderId, expiresAt || Date.now() + selectedPlan.days * 86400000)
    }
    const tick = async () => {
      if (cancelled) return
      attempts += 1
      if (attempts >= 6) setSlow(true)
      const result = await checkSubscriptionOrder(orderId, plan)
      if (cancelled) return
      if (result.ok && result.failed) {
        setError(result.error || 'Payment failed or was cancelled. Please try again.')
        setStage('form')
        return
      }
      if (result.ok && result.pendingApproval) { setStage('awaiting'); return }
      if (result.ok && result.paid) { succeed(result.expiresAt); return }
      if (!demo && attempts >= 6 && !autoSubmitted) {
        autoSubmitted = true
        const review = await checkSubscriptionOrder(orderId, plan, true)
        if (cancelled) return
        if (review.ok && review.failed) {
          setError(review.error || 'Payment failed or was cancelled. Please try again.')
          setStage('form')
          return
        }
        if (review.ok && review.pendingApproval) { setStage('awaiting'); return }
        if (review.ok && review.paid) { succeed(review.expiresAt); return }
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
    if (!network) { setError('Please select your payment network (M-Pesa, Airtel Money, Tigo Pesa, or Halotel).'); return }
    const msisdn = normalizePhone(phone)
    if (!msisdn) { setError('Enter a valid Tanzanian number, e.g. 0712 345 678'); return }
    setLoading(true)
    try {
      const order = await createSubscriptionOrder(plan, msisdn, network || undefined)
      if (!order.orderId) throw new Error('Payment service did not return an order id')
      setOrderId(order.orderId); setDemo(!!order.demo); setSlow(false); setStage('pending')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally { setLoading(false) }
  }

  async function handleSubmitForReview() {
    if (!orderId) return
    setLoading(true); setError('')
    try {
      const result = await checkSubscriptionOrder(orderId, plan, true)
      if (result.ok && result.failed) {
        setError(result.error || 'Payment failed or was cancelled. Please try again.')
        setStage('form')
        return
      }
      if (result.ok && result.pendingApproval) { setStage('awaiting'); return }
      if (result.ok && result.paid) {
        applySuccess(plan, phone, orderId || 'active', result.expiresAt || Date.now() + selectedPlan.days * 86400000)
        return
      }
      setError(result.error || 'Could not submit payment for approval. Please try again.')
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setLoading(false) }
  }

  async function handleCheckApproval() {
    setLoading(true); setError('')
    try {
      const result = await syncSubscriptionStatus()
      if (result.ok && result.paid && result.expiresAt) {
        const nextPlan: PlanId = isPlanId(result.plan)
          ? result.plan
          : isPlanId(result.subscription?.plan)
            ? result.subscription!.plan as PlanId
            : plan
        applySuccess(
          nextPlan,
          result.phone || result.subscription?.phone || phone,
          result.orderId || result.subscription?.orderId || orderId || 'active',
          result.expiresAt,
          result.subscription?.startedAt,
        )
      } else if (result.ok && result.failed) {
        setError(result.error || 'Payment failed. Please try again.')
      } else {
        setError('Not approved yet. Please wait while we verify your payment.')
      }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#05070D]/80 p-4" style={{ fontFamily: 'Poppins, sans-serif' }} role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && stage !== 'pending') closeModal() }}>
      <div className="sub-modal">
        {/* Header */}
        <div className="sub-header">
          <div className="flex items-center gap-3">
            <div className="sub-crown"><Crown size={22} /></div>
            <div>
              <h2 className="sub-title">Premium Subscription</h2>
              <p className="sub-subtitle">{channelName ? `Unlock "${channelName}" and every premium channel.` : 'Unlock every premium channel on Kitonga TV.'}</p>
            </div>
          </div>
          <button onClick={closeModal} disabled={stage === 'pending' && loading} className="sub-close" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {stage === 'form' && (
          <div className="sub-body">
            {/* Pricing Cards */}
            <div className="sub-pricing-row">
              {displayPlans.map((option) => {
                const selected = plan === option.id
                const isPopular = option.id === 'week'
                const hasOffer = option.offer != null && option.offer > 0 && option.offer < option.amount
                const blurb = PLANS.find((p) => p.id === option.id)?.blurb || ''
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setPlan(option.id)}
                    className={`sub-price-card${selected ? ' selected' : ''}${isPopular ? ' popular' : ''}`}
                  >
                    {isPopular && <span className="sub-popular-badge">MOST POPULAR</span>}
                    {selected && <span className="sub-check"><Check size={12} strokeWidth={3} /></span>}
                    <span className="sub-price-label">{option.label}</span>
                    {hasOffer ? (
                      <span className="sub-price-amount">
                        {formatTZS(option.offer!)}
                        <span className="sub-price-old">{formatTZS(option.amount)}</span>
                      </span>
                    ) : (
                      <span className="sub-price-amount">{formatTZS(option.price)}</span>
                    )}
                    {hasOffer && <span className="sub-offer-tag">OFFER</span>}
                    <span className="sub-price-desc">{blurb}</span>
                  </button>
                )
              })}
            </div>

            {/* Network Selection */}
            <div className="sub-section">
              <p className="sub-section-label">Choose Your Payment Network</p>
              <div className="sub-network-row">
                {NETWORKS.map((net) => {
                  const selected = network === net.id
                  return (
                    <button
                      key={net.id}
                      type="button"
                      onClick={() => setNetwork(net.id)}
                      className={`sub-network-card${selected ? ' selected' : ''}`}
                    >
                      {selected && <span className="sub-net-check"><Check size={12} strokeWidth={3} /></span>}
                      <img src={net.logo} alt={net.label} className="sub-net-logo" onError={(e) => { const t = e.currentTarget; t.style.display = 'none'; const dot = t.nextElementSibling as HTMLElement | null; if (dot) dot.style.display = 'block' }} />
                      <span className="sub-net-dot" style={{ background: net.color, display: 'none' } as React.CSSProperties} />
                      <span className="sub-net-name">{net.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Mobile Number */}
            <div className="sub-section">
              <p className="sub-section-label">Enter Mobile Money Number</p>
              <div className="sub-phone-input">
                <Smartphone size={18} className="sub-phone-icon" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0712 345 678"
                  autoComplete="tel"
                />
              </div>
              <p className="sub-phone-hint">Works with M-Pesa, Airtel Money, Tigo Pesa and Halotel. You will approve the payment with a USSD prompt on your phone.</p>
            </div>

            {/* Payment Summary */}
            <div className="sub-summary">
              <div className="sub-summary-row"><span>Selected Plan</span><span>{selectedPlan.label}</span></div>
              <div className="sub-summary-row"><span>Network</span><span>{selectedNetwork?.label ?? 'Not selected'}</span></div>
              <div className="sub-summary-row"><span>Mobile Number</span><span>{normalizePhone(phone) || '—'}</span></div>
              <div className="sub-summary-row total"><span>Total</span><span>{formatTZS(selectedPlan.price)}</span></div>
            </div>

            {error && <div className="sub-error">{error}</div>}

            {/* Pay Button */}
            <button onClick={handlePay} disabled={loading} className="sub-pay-btn">
              {loading ? <Loader2 size={18} className="animate-spin" /> : <Lock size={16} />}
              {loading ? 'Processing...' : 'Secure Mobile Money Payment'}
            </button>
          </div>
        )}

        {stage === 'pending' && (
          <div className="sub-status">
            <div className="sub-status-spinner"><Loader2 size={28} className="animate-spin" /></div>
            <h3 className="sub-status-title">Check your phone</h3>
            <p className="sub-status-desc">Approve the {formatTZS(selectedPlan.price)} payment prompt on {normalizePhone(phone) || phone} to complete your {selectedPlan.label} subscription.</p>
            {demo && <p className="sub-status-demo">Demo mode: payment will be recorded for admin approval.</p>}
            {orderId && <p className="sub-status-order">Order: {orderId}</p>}
            {slow && !demo && (
              <div className="sub-status-actions" style={{ marginTop: 12 }}>
                <p className="sub-status-desc">Money already deducted from your phone but the prompt is still pending? Submit it for approval and the admin will confirm it.</p>
                <button onClick={handleSubmitForReview} disabled={loading} className="sub-pay-btn small">
                  {loading ? 'Submitting...' : 'I have paid — Submit for approval'}
                </button>
              </div>
            )}
            {error && <div className="sub-error">{error}</div>}
            <button onClick={() => { setStage('form'); setOrderId(null); setSlow(false); setError('') }} disabled={loading} className="sub-cancel">Cancel</button>
          </div>
        )}

        {stage === 'awaiting' && (
          <div className="sub-status">
            <div className="sub-status-clock"><Clock size={28} /></div>
            <h3 className="sub-status-title">Waiting for admin approval</h3>
            <p className="sub-status-desc">Your payment has been received. The admin will confirm your {selectedPlan.label} subscription before access is unlocked.</p>
            {orderId && <p className="sub-status-order">Order: {orderId}</p>}
            {error && <div className="sub-error">{error}</div>}
            <div className="sub-status-actions">
              <button onClick={handleCheckApproval} disabled={loading} className="sub-pay-btn small">{loading ? 'Checking...' : 'Check approval'}</button>
              <button onClick={closeModal} className="sub-close-btn">Close</button>
            </div>
          </div>
        )}

        {stage === 'success' && (
          <div className="sub-status">
            <div className="sub-status-success"><Check size={30} /></div>
            <h3 className="sub-status-title">Subscription active</h3>
            <p className="sub-status-desc">
              Your {selectedPlan.label} plan is now active. Enjoy all premium channels.
              {nextUpgrade && ` Upgrade to ${nextUpgrade.label} for more days and keep watching longer.`}
            </p>
            {nextUpgrade ? (
              <div className="sub-status-actions">
                <button onClick={() => startUpgrade(nextUpgrade.id)} className="sub-pay-btn small">
                  Upgrade to {nextUpgrade.label}
                </button>
                <button onClick={closeModal} className="sub-close-btn">Start watching</button>
              </div>
            ) : (
              <button onClick={closeModal} className="sub-pay-btn">Start watching</button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
