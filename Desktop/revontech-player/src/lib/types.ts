export interface Channel {
  id?: string
  name: string
  streamUrl: string
  iconUrl: string
  category: string
  linkType: 'HLS' | 'DASH' | 'DRM' | 'M3U8'
  drmKid: string
  drmKey: string
  isActive: boolean
  requiresPayment: boolean
  order: number
  visibleOnWebsite: boolean
  hidden: boolean
  nativeHls?: boolean
  createdAt: number
}

export const CATEGORIES = [
  'Sport',
  'Movie',
  'Music',
  'News',
  'Kids',
  'Religion',
  'General',
  'Wild',
  'FREE CHANNELS',
] as const

export const LINK_TYPES = ['HLS', 'DASH', 'DRM', 'M3U8'] as const
