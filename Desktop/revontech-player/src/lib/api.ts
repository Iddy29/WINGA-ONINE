import type { Channel } from './types'

const EMBEDDED: Channel[] = [
  { id: "baby", name: "Baby TV", category: "Kids", linkType: "DRM", streamUrl: "https://cache07.zapitv.com/live/eds_c2/BABYTV/dash_live_ez/BABYTV.mpd", iconUrl: "https://i.ibb.co/9HBRGTzS/71981.jpg", drmKid: "7556319f3ce54d51b955fa0887ee7388", drmKey: "d36a3893e796b5934d17fd866f133a82", isActive: true, requiresPayment: true, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "wwe", name: "WWE", category: "General", linkType: "HLS", streamUrl: "https://dpv6ceilvhyrw.cloudfront.net/v1/master/3722c60a815c199d9c0ef36c5b73da68a62b09d1/cc-7ufe851j0vqbg/playlist.m3u8", iconUrl: "https://i.ibb.co/bgYXXKPH/71844.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: true, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "dodoma", name: "Dodoma", category: "FREE CHANNELS", linkType: "HLS", streamUrl: "https://goliveafrica.media:9998/live/625965017ed69/index.m3u8", iconUrl: "https://files.catbox.moe/bjao5y.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "traceurban", name: "Trace Urban", category: "Music", linkType: "HLS", streamUrl: "https://lightning-traceurban-samsungau.amagi.tv/playlist720p.m3u8", iconUrl: "https://i.ibb.co/mVbY24Mt/71836.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "cartoon", name: "Cartoon Network", category: "Kids", linkType: "HLS", streamUrl: "https://cdn4.skygo.mn/live/disk1/Cartoon_Network/HLSv3-FTA/Cartoon_Network.m3u8", iconUrl: "https://i.ibb.co/HphLxnZg/71985.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: true, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "cbeebies", name: "CBEEBIES", category: "General", linkType: "HLS", streamUrl: "https://cdn4.skygo.mn/live/disk1/Cbeebies/HLSv3-FTA/Cbeebies.m3u8", iconUrl: "https://i.ibb.co/hFmnHL2F/71988.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: true, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "abood", name: "Abood TV", category: "Movie", linkType: "HLS", streamUrl: "https://goliveafrica.media:9998/live/68666eb6ea609/index.m3u8", iconUrl: "https://files.catbox.moe/wxjtuw.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "rt", name: "Russia Today", category: "News", linkType: "HLS", streamUrl: "http://sat1liveios-i.akamaihd.net/hls/live/205904/ios/rtlive/master002.m3u8", iconUrl: "https://files.catbox.moe/xdk25m.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "tanzania", name: "Tanzania Safari", category: "FREE CHANNELS", linkType: "HLS", streamUrl: "http://stream-134630.castr.net/5fe35eae8c53540cab83659a/live_31dabe40323511f08b8efff0016f3b67/index.m3u8", iconUrl: "https://files.catbox.moe/3d5u94.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 15, visibleOnWebsite: false, hidden: false, createdAt: Date.now() },
  { id: "tbc1", name: "TBC 1", category: "FREE CHANNELS", linkType: "HLS", streamUrl: "http://stream-134630.castr.net/5fe35eae8c53540cab83659a/live_f9bd5b30323411f0a32aaf26f944974f/tracks-v1a1/index.m3u8", iconUrl: "https://i.ibb.co/yckX2p1Y/71839.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: true, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "tbc2", name: "TBC 2", category: "FREE CHANNELS", linkType: "HLS", streamUrl: "http://stream-134630.castr.net/5fe35eae8c53540cab83659a/live_17ad3c50323511f08f79733d2dd68583/index.fmp4.m3u8", iconUrl: "https://i.ibb.co/nqp3kXxv/71837.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: true, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "arise", name: "Arise and Shine", category: "Religion", linkType: "HLS", streamUrl: "http://ffg.gogo8k.me/play/live.php?mac=00:1A:79:CC:C6:DC&stream=1513153&extension=m3u8&play_token=GbuqIUaahv&sn2=", iconUrl: "https://files.catbox.moe/48mmtt.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "bbc", name: "BBC News", category: "FREE CHANNELS", linkType: "HLS", streamUrl: "http://technologycloud.eu/play/live.php?mac=00:1A:79:B5:CA:78&stream=1916198&extension=ts&play_token=rbRmmYPCY5", iconUrl: "https://i.ibb.co/Mk2WTS0x/71840.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "traceafrica", name: "Trace Africa", category: "Music", linkType: "HLS", streamUrl: "http://line.great-pro.cc/live/legenduk00447908845311/UKNCMZGUGB/140452.ts", iconUrl: "https://files.catbox.moe/10gf3x.png", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "history", name: "History", category: "News", linkType: "HLS", streamUrl: "http://192.142.28.99:8089/hls/f0bf7329f575366ad0883fc42494cf9f/47876_2146.ts", iconUrl: "https://i.ibb.co/sdWN1rQR/71980.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "chamuka", name: "Chamuka TV", category: "Movie", linkType: "HLS", streamUrl: "http://ffg.gogo8k.me/play/live.php?mac=00:1A:79:CC:C6:DC&stream=1513171&extension=ts&play_token=MMJigwudZU&sn2=", iconUrl: "https://files.catbox.moe/z4hffi.png", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "brothers", name: "BROTHERS (X)", category: "Adult", linkType: "HLS", streamUrl: "http://88.212.7.11/live/test_brazzers_hd_hevc/playlist.m3u8", iconUrl: "https://files.catbox.moe/k18y4h.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: true, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "sonymax", name: "Sony Max", category: "Movie", linkType: "HLS", streamUrl: "http://ffg.gogo8k.me/play/live.php?mac=00:1A:79:CC:C6:DC&stream=1513171&extension=ts&play_token=MMJigwudZU&sn2=", iconUrl: "https://i.ibb.co/5X39RW7y/71842.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "sonypix", name: "Sony Pix", category: "Movie", linkType: "HLS", streamUrl: "http://ffg.gogo8k.me/play/live.php?mac=00:1A:79:CC:C6:DC&stream=441205&extension=ts&play_token=IdSmSRA2Rw&sn2=", iconUrl: "https://files.catbox.moe/i2dcrs.png", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "natgeo", name: "Nat Geo", category: "News", linkType: "HLS", streamUrl: "http://mag.trexlive.me/play/live.php?mac=00:1a:79:be:27:e4&stream=1916215&extension=ts&play_token=Pv360myEgu", iconUrl: "https://i.ibb.co/cSJSz9cC/71982.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "natgeowild", name: "Nat Geo Wild", category: "Wild", linkType: "HLS", streamUrl: "http://ffg.gogo8k.me/play/live.php?mac=00:1A:79:CC:C6:DC&stream=1789966&extension=m3u8&play_token=ycnzlcCN12&sn2", iconUrl: "https://i.ibb.co/NdXjT0xv/71983.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "skynews", name: "Sky News", category: "News", linkType: "HLS", streamUrl: "http://103.245.167.28/tot/31b003ab7e7749a798fe00424e3dd9ff.m3u8", iconUrl: "https://files.catbox.moe/aacier.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "abc", name: "ABC News", category: "News", linkType: "HLS", streamUrl: "http://abclive.abcnews.com/i/abc_live4@136330/index_1200_av-b.m3u8", iconUrl: "https://files.catbox.moe/qwe7tx.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: true, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "cnn", name: "CNN", category: "News", linkType: "HLS", streamUrl: "http://d1hya96e2cm7qi.cloudfront.net/Live/_definst_/sweetbcha1novD177_W_150.sdp/media_7419.m3u8", iconUrl: "https://i.ibb.co/Xxr4f55y/71984.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: true, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "aljazeera", name: "Al Jazeera", category: "News", linkType: "HLS", streamUrl: "http://royalibox.com/live/vk1355wmmq/7eqqmnovrx/279310.m3u8", iconUrl: "https://i.ibb.co/5XybZJXS/71841.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: true, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
  { id: "espn2", name: "ESPN 2", category: "Sport", linkType: "HLS", streamUrl: "http://1tv41.icu:8080/live/40405596/40405596/99623.m3u8", iconUrl: "https://files.catbox.moe/gnqxql.jpg", drmKid: "", drmKey: "", isActive: true, requiresPayment: false, order: 0, visibleOnWebsite: true, hidden: false, createdAt: Date.now() },
]

export async function getChannels(): Promise<Channel[]> {
  return EMBEDDED
}

export async function addChannel(channel: Omit<Channel, 'id' | 'createdAt'>): Promise<Channel> {
  const ch = { ...channel, id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, createdAt: Date.now() }
  EMBEDDED.push(ch as Channel)
  return ch as Channel
}

export async function updateChannel(id: string, channel: Partial<Channel>): Promise<Channel> {
  const idx = EMBEDDED.findIndex((c) => c.id === id)
  if (idx === -1) throw new Error('Not found')
  EMBEDDED[idx] = { ...EMBEDDED[idx], ...channel }
  return EMBEDDED[idx]
}

export async function deleteChannel(id: string): Promise<void> {
  const idx = EMBEDDED.findIndex((c) => c.id === id)
  if (idx !== -1) EMBEDDED.splice(idx, 1)
}

export async function getCdnToken(): Promise<string> {
  return ''
}
