export interface Channel {
  id?: string
  name: string
  streamUrl: string
  iconUrl: string
  category: string
  linkType: 'HLS' | 'DASH' | 'DRM'
  drmKid: string
  drmKey: string
  isActive: boolean
  requiresPayment: boolean
  order: number
  visibleOnWebsite: boolean
  hidden: boolean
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
  'Habari',
  'Adult',
] as const

export const LINK_TYPES = ['HLS', 'DASH', 'DRM'] as const
