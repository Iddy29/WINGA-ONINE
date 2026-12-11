export type ChannelSource = 'api' | 'cdn'

const SOURCE_KEY = 'kitonga_channel_source'

export function getChannelSource(): ChannelSource {
  try {
    return localStorage.getItem(SOURCE_KEY) === 'cdn' ? 'cdn' : 'api'
  } catch {
    return 'api'
  }
}

export function setChannelSource(source: ChannelSource): void {
  try {
    localStorage.setItem(SOURCE_KEY, source)
  } catch {
    // ignore storage failures
  }
}
