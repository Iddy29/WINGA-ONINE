import { initializeApp } from 'firebase/app'
import type { Channel } from './types'

const firebaseConfig = {
  apiKey: 'AIzaSyANWodzlGTb1S7FrbG5aTbYeca6E-gxeSk',
  authDomain: 'revontech-6c62d.firebaseapp.com',
  projectId: 'revontech-6c62d',
  storageBucket: 'revontech-6c62d.firebasestorage.app',
  messagingSenderId: '932084301099',
  appId: '1:932084301099:web:6c455d838f922c3cf1596e',
  databaseURL: 'https://tweve-stream-default-rtdb.firebaseio.com',
}

const app = initializeApp(firebaseConfig)

let dbPromise: Promise<any> | null = null
let authReady: Promise<void> | null = null

async function ensureAuth(): Promise<void> {
  if (!authReady) {
    authReady = (async () => {
      const { getAuth, signInAnonymously, onAuthStateChanged } = await import('firebase/auth')
      const auth = getAuth(app)
      await new Promise<void>((resolve) => {
        const unsub = onAuthStateChanged(auth, (user) => {
          if (user) { unsub(); resolve() }
        })
        signInAnonymously(auth).catch(() => {
          unsub()
          resolve()
        })
      })
    })()
  }
  return authReady
}

async function getFirebaseDb(): Promise<any> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const { getDatabase } = await import('firebase/database')
      return getDatabase(app)
    })()
  }
  return dbPromise
}

export async function getChannels(): Promise<Channel[]> {
  const db = await getFirebaseDb()
  const { ref, get } = await import('firebase/database')
  const snap = await get(ref(db, 'channels'))
  if (!snap.exists()) return []
  const data = snap.val()
  return Object.entries(data).map(([id, val]: [string, any]) => ({
    id,
    ...(val as Omit<Channel, 'id'>),
  }))
}

export async function addChannel(channel: Omit<Channel, 'id' | 'createdAt'>): Promise<string> {
  await ensureAuth()
  const db = await getFirebaseDb()
  const { ref, push, set } = await import('firebase/database')
  const newRef = push(ref(db, 'channels'))
  await set(newRef, { ...channel, createdAt: Date.now() })
  return newRef.key!
}

export async function updateChannel(id: string, channel: Partial<Channel>): Promise<void> {
  await ensureAuth()
  const db = await getFirebaseDb()
  const { ref, update } = await import('firebase/database')
  await update(ref(db, `channels/${id}`), channel)
}

export async function deleteChannel(id: string): Promise<void> {
  await ensureAuth()
  const db = await getFirebaseDb()
  const { ref, remove } = await import('firebase/database')
  await remove(ref(db, `channels/${id}`))
}

export async function getCdnToken(): Promise<string> {
  try {
    const db = await getFirebaseDb()
    const { ref, get } = await import('firebase/database')
    const snap = await get(ref(db, 'token'))
    if (snap.exists()) {
      const val = snap.val()
      const token = typeof val === 'string' ? val : val?.token || val?.value
      if (token) return token
    }
  } catch {}
  try {
    const r = await fetch('/api/token', { cache: 'no-store' })
    if (r.ok) {
      const data = await r.json()
      if (data && data.token) return data.token
    }
  } catch {}
  return ''
}

export async function seedChannels(channels: Omit<Channel, 'id' | 'createdAt'>[]): Promise<void> {
  await ensureAuth()
  const db = await getFirebaseDb()
  const { ref, update } = await import('firebase/database')
  const batch: Record<string, any> = {}
  for (const ch of channels) {
    const key = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    batch[key] = { ...ch, createdAt: Date.now() }
  }
  await update(ref(db, 'channels'), batch)
}
