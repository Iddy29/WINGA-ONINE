export type ChannelSource = 'api' | 'cdn'

const SOURCE_KEY = 'kitonga_channel_source'
const MIGRATION_KEY = 'kitonga_source_migrated_v2'

export function getChannelSource(): ChannelSource {
  try {
    // One-time reset so existing browsers that were left on CDN switch to API.
    if (!localStorage.getItem(MIGRATION_KEY)) {
      localStorage.setItem(MIGRATION_KEY, '1')
      localStorage.setItem(SOURCE_KEY, 'api')
      return 'api'
    }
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
