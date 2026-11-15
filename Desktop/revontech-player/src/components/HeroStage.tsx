import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Channel } from '../lib/types'
import Hero3DScene from './Hero3DScene'

const CYCLE_MS = 4200

interface Props {
  channels: Channel[]
  children: ReactNode
}

export default function HeroStage({ channels, children }: Props) {
  const [index, setIndex] = useState(0)
  const [screenOn, setScreenOn] = useState(false)
  const [pressing, setPressing] = useState(false)
  const [pressId, setPressId] = useState(0)
  const [displayed, setDisplayed] = useState<Channel | undefined>(undefined)
  const buttonContactRef = useRef<() => void>(() => {})
  const contactTimersRef = useRef<number[]>([])

  const showcase = useMemo(() => {
    const withArt = channels.filter((channel) => channel.iconUrl)
    const seen = new Set<string>()
    const varied: Channel[] = []
    for (const channel of withArt) {
      if (!seen.has(channel.category)) {
        seen.add(channel.category)
        varied.push(channel)
      }
    }
    for (const channel of withArt) {
      if (varied.length >= 8) break
      if (!varied.includes(channel)) varied.push(channel)
    }
    return varied.slice(0, 8)
  }, [channels])

  useEffect(() => {
    setIndex(0)
    setScreenOn(false)
    setDisplayed(undefined)
  }, [showcase.length])

  const advanceChannel = useCallback(() => {
    if (!screenOn) {
      setScreenOn(true)
      return
    }
    setIndex((current) => showcase.length ? (current + 1) % showcase.length : 0)
    setScreenOn(true)
  }, [screenOn, showcase.length])
  buttonContactRef.current = advanceChannel

  const startRemotePress = useCallback(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPressing(false)
      buttonContactRef.current()
      return
    }
    setPressId((current) => current + 1)
    setPressing(true)
    const timer = window.setTimeout(() => {
      contactTimersRef.current = contactTimersRef.current.filter((id) => id !== timer)
      buttonContactRef.current()
    }, 180)
    contactTimersRef.current.push(timer)
  }, [])

  useEffect(() => () => {
    contactTimersRef.current.forEach((timer) => window.clearTimeout(timer))
    contactTimersRef.current = []
  }, [])

  useEffect(() => {
    if (!pressing) return
    let frame = 0
    const started = performance.now()
    const release = (now: number) => {
      if (now - started >= 460) {
        setPressing(false)
        return
      }
      frame = window.requestAnimationFrame(release)
    }
    frame = window.requestAnimationFrame(release)
    return () => window.cancelAnimationFrame(frame)
  }, [pressing, pressId])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setScreenOn(true)
      return
    }
    const firstPress = window.setTimeout(startRemotePress, 2400)
    const cycle = window.setInterval(startRemotePress, CYCLE_MS + 900)
    return () => {
      window.clearTimeout(firstPress)
      window.clearInterval(cycle)
    }
  }, [startRemotePress])

  const active = showcase[index % Math.max(showcase.length, 1)]

  return (
    <section className={`hero-stage${screenOn ? ' screen-on' : ''}`} aria-labelledby="welcome-title">
      <div className="stage-visual">
        <div className="scene-lights" />
        <Hero3DScene active={active} screenOn={screenOn} pressing={pressing} pressId={pressId} onPressStart={startRemotePress} onChannelShown={setDisplayed} />
        <span className="scene-caption" aria-live="polite">
          {screenOn ? `CLICK THE REMOTE TO CHANGE CHANNEL · ${active?.name ?? displayed?.name ?? 'KITONGA TV'}` : 'PRESS THE REMOTE TO TURN ON THE TV'}
        </span>
      </div>
      <div className="stage-inner">{children}</div>
    </section>
  )
}
