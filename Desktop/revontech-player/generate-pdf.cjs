const PDFDocument = require('pdfkit')
const fs = require('fs')

const doc = new PDFDocument({
  size: 'A4',
  margins: { top: 50, bottom: 50, left: 50, right: 50 },
  info: {
    Title: 'IPTV DRM Streaming Platform - Full Setup Guide',
    Author: 'Revontech Player',
  }
})

const outPath = 'C:\\Users\\mrcyber\\Desktop\\IPTV_Setup_Guide.pdf'
const stream = fs.createWriteStream(outPath)
doc.pipe(stream)

const pageWidth = doc.page.width - 100

function title(text, size = 22) {
  doc.fontSize(size).fillColor('#1a1a2e').font('Helvetica-Bold').text(text, { align: 'left' })
  doc.moveDown(0.3)
  doc.strokeColor('#e94560').lineWidth(2).moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke()
  doc.moveDown(0.5)
}

function heading(text, size = 14) {
  doc.fontSize(size).fillColor('#16213e').font('Helvetica-Bold').text(text)
  doc.moveDown(0.3)
}

function para(text, size = 10) {
  doc.fontSize(size).fillColor('#333333').font('Helvetica').text(text, { lineGap: 3 })
  doc.moveDown(0.3)
}

function code(text) {
  const startY = doc.y
  doc.fontSize(8.5).fillColor('#d4d4d4').font('Courier')
  const textWidth = doc.widthOfString(text)
  const bgWidth = Math.min(textWidth + 20, pageWidth)
  doc.rect(50, startY - 3, bgWidth, 0) // measured later
  doc.fillColor('#1e1e1e').rect(50, startY - 5, pageWidth, 0)
  doc.fillColor('#569cd6').font('Courier').fontSize(8.5).text(text, 55, startY, { width: pageWidth - 10, lineGap: 2 })
  doc.moveDown(0.3)
  doc.fillColor('#333333').font('Helvetica')
}

function bullet(text, size = 10) {
  doc.fontSize(size).fillColor('#333333').font('Helvetica').text(`  \u2022  ${text}`, { lineGap: 2 })
}

function channelRow(name, kid, key, streamUrl) {
  doc.fontSize(8.5).fillColor('#333').font('Helvetica-Bold').text(name, { continued: true })
  doc.font('Helvetica').text(`  |  KID: ${kid}  |  Key: ${key}`)
  doc.fontSize(7.5).fillColor('#666').text(`    ${streamUrl}`)
  doc.moveDown(0.15)
}

// =================== COVER PAGE ===================
doc.moveDown(5)
doc.fontSize(32).fillColor('#1a1a2e').font('Helvetica-Bold').text('IPTV DRM Streaming Platform', { align: 'center' })
doc.moveDown(0.5)
doc.fontSize(18).fillColor('#e94560').font('Helvetica').text('Full Setup & Integration Guide', { align: 'center' })
doc.moveDown(1)
doc.fontSize(12).fillColor('#555').text('Azam TV DRM Channels with ClearKey Decryption', { align: 'center' })
doc.text('HLS + DASH Proxy on Vercel Edge', { align: 'center' })
doc.moveDown(3)
doc.fontSize(10).fillColor('#888').text('Deployed at: https://revontech-player.vercel.app', { align: 'center' })
doc.moveDown(0.5)
doc.fontSize(9).fillColor('#aaa').text('Generated: June 2026', { align: 'center' })

// =================== TABLE OF CONTENTS ===================
doc.addPage()
title('Table of Contents', 20)
doc.fontSize(11).fillColor('#333').font('Helvetica')
const toc = [
  '1. Architecture Overview',
  '2. Tech Stack & Dependencies',
  '3. Project Structure',
  '4. Vercel Edge Proxy (api/proxy.js)',
  '5. Video Player Component (VideoPlayer.tsx)',
  '6. Channel Definitions (api.ts)',
  '7. CDN Token Logic',
  '8. DASH/DRM Flow - Azam TV Channels',
  '9. HLS Flow - Free Channels',
  '10. ClearKey Decryption Details',
  '11. Path-Based Proxy URLs',
  '12. Vercel Configuration',
  '13. Deployment Steps',
  '14. Azam TV Channel Reference',
  '15. Troubleshooting',
]
toc.forEach(t => { doc.text(t, { lineGap: 4 }) })

// =================== 1. ARCHITECTURE ===================
doc.addPage()
title('1. Architecture Overview')
para('This IPTV streaming platform plays DRM-encrypted DASH streams and clear HLS streams through a Vercel Edge proxy. The key challenge is that Azam TV DRM streams require a cdntoken for CDN access and Widevine/PlayReady/Nagra ContentProtection must be stripped to use ClearKey decryption in the browser.')
doc.moveDown(0.3)
heading('Request Flow (DRM Channel)')
para('1. User clicks channel -> VideoPlayer.tsx loads Shaka Player')
para('2. Shaka requests MPD through Vercel proxy: /api/proxy/B64(mpdUrl)?cdntoken=JWT')
para('3. Proxy fetches MPD from Azam CDN with cdntoken, strips Widevine/PlayReady/Nagra ContentProtection, leaves only mp4protection with default_KID, rewrites SegmentTemplate URLs to path-based proxy URLs')
para('4. Shaka reads ClearKey config from player.configure({ drm: { clearKeys: { kid: key } } })')
para('5. Shaka requests init/media segments through proxy: /api/proxy/B64(cdnBase)/segment.mp4?cdntoken=JWT')
para('6. Proxy fetches segments from CDN with cdntoken and passes them through')
para('7. Shaka decrypts segments using ClearKey and plays video')
doc.moveDown(0.3)
heading('Request Flow (HLS Channel)')
para('1. User clicks channel -> VideoPlayer.tsx loads HLS.js')
para('2. HLS.js requests m3u8 through proxy: /api/proxy/B64(m3u8Url)?cdntoken=JWT')
para('3. Proxy fetches m3u8, rewrites all segment URLs to proxy URLs')
para('4. HLS.js requests segments through proxy URLs')
para('5. Proxy fetches segments and passes them through')

// =================== 2. TECH STACK ===================
doc.addPage()
title('2. Tech Stack & Dependencies')
bullet('React 19 + TypeScript + Vite')
bullet('Shaka Player 5.x (DASH/DRM playback with ClearKey support)')
bullet('HLS.js (HLS playback for non-DRM channels)')
bullet('Vercel Edge Functions (proxy with cdntoken injection)')
bullet('Tailwind CSS (styling)')
doc.moveDown(0.5)
heading('Package Dependencies')
code(`"dependencies": {
  "hls.js": "^1.6.2",
  "react": "^19.1.0",
  "react-dom": "^19.1.0",
  "shaka-player": "^5.0.0"
}`)

// =================== 3. PROJECT STRUCTURE ===================
title('3. Project Structure')
code(`revontech-player/
  api/
    proxy.js          # Vercel Edge Function - proxy & MPD rewriting
  src/
    components/
      VideoPlayer.tsx  # HLS.js + Shaka Player component
    lib/
      api.ts           # Channel definitions & getCdnToken()
      types.ts         # TypeScript interfaces
    App.tsx            # Main app with channel grid
    main.tsx           # Entry point
  vercel.json          # Vercel routing config
  package.json`)

// =================== 4. PROXY ===================
doc.addPage()
title('4. Vercel Edge Proxy (api/proxy.js)')
para('The proxy handles all network requests between the browser and CDN servers. It supports two URL formats:')
doc.moveDown(0.2)
heading('URL Formats')
bullet('Full URL (base64url encoded): /api/proxy/B64URL?cdntoken=TOKEN')
bullet('Path-based (for DASH segments): /api/proxy/B64(CDN_BASE)/segment-path?cdntoken=TOKEN')
doc.moveDown(0.3)
heading('What the proxy does for MPD/DASH requests:')
bullet('Fetches the MPD from the CDN with cdntoken appended')
bullet('Strips Widevine ContentProtection (urn:uuid:edef8ba9)')
bullet('Strips PlayReady ContentProtection (urn:uuid:9a04f079)')
bullet('Strips Nagra ContentProtection (urn:uuid:adb41c24)')
bullet('Strips all cenc:pssh elements')
bullet('Keeps only mp4protection with cenc:default_KID (needed for ClearKey)')
bullet('Removes Location elements (prevents Shaka from bypassing proxy)')
bullet('Removes BaseURL elements')
bullet('Rewrites SegmentTemplate initialization/media to path-based proxy URLs')
bullet('Rewrites SegmentTemplate URLs format: /api/proxy/B64(cdnBase)/$RepresentationID$-p=X-init.mp4?cdntoken=TOKEN')
doc.moveDown(0.3)
heading('What the proxy does for M3U8/HLS requests:')
bullet('Fetches m3u8 from CDN')
bullet('Rewrites all segment URLs to proxy URLs (base64url encoded)')
bullet('Rewrites EXT-X-KEY URI attributes to proxy URLs')
doc.moveDown(0.3)
heading('What the proxy does for segment requests:')
bullet('Passes through directly from CDN to browser')
bullet('Adds cdntoken query param for Azam TV CDN domains')
bullet('Adds CORS headers (Access-Control-Allow-Origin: *)')
bullet('Adds Origin/Referer headers for Azam TV CDN (revontechtv.online)')
doc.moveDown(0.3)
heading('CDN Token Logic')
para('The proxy only adds cdntoken for these CDN domains: azamtvltd.co.tz, secureswiftcontent.com, zapitv.com, edgenextcdn.net')

// =================== 5. VIDEO PLAYER ===================
doc.addPage()
title('5. Video Player Component (VideoPlayer.tsx)')
heading('Key Functions')
bullet('toBase64Url(str): Converts string to base64url encoding (for proxy URLs)')
bullet('proxyUrl(target, cdntoken): Generates path-based proxy URL with optional cdntoken')
doc.moveDown(0.3)
heading('DASH/DRM Playback Flow')
para('1. Import Shaka Player dynamically')
para('2. Configure ClearKey: player.configure({ drm: { clearKeys: { kid: key }, preferredKeySystems: [\'org.w3.clearkey\'] } })')
para('3. Load MPD through proxy: player.load(proxyUrl(streamUrl, cdntoken))')
para('4. All segment requests automatically go through proxy (MPD contains proxy URLs)')
doc.moveDown(0.3)
heading('HLS Playback Flow')
para('1. Load m3u8 through proxy via HLS.js: hls.loadSource(proxyUrl(streamUrl, cdntoken))')
para('2. All segment requests automatically go through proxy (m3u8 contains proxy URLs)')

// =================== 6. CHANNEL DEFINITIONS ===================
doc.addPage()
title('6. Channel Definitions (api.ts)')
para('All channel data is embedded in api.ts with DRM keys for Azam TV channels. The getCdnToken() function fetches a fresh JWT token from Firebase RTDB.')
doc.moveDown(0.3)
heading('getCdnToken() Logic')
para('1. Check if cached token is still valid (1 hour TTL)')
para('2. Fetch fresh token from: https://tweve-stream-default-rtdb.firebaseio.com/tokens/global.json')
para('3. Falls back to hardcoded JWT token if fetch fails')
para('4. The JWT contains: exp (expiry), sip (allowed IP), session_cdn_id, client_id')

// =================== 7. CDN TOKEN ===================
title('7. CDN Token Logic')
para('The cdntoken JWT is obtained from Azam TV\'s Firebase RTDB. It authenticates with the CDN to access encrypted streams.')
doc.moveDown(0.2)
heading('Token Source')
code('RTDB URL: https://tweve-stream-default-rtdb.firebaseio.com/tokens/global.json\nReturns: { value: "eyJ...", cdnHost: "https://cdnedgch2.azamtvltd.co.tz" }')
doc.moveDown(0.2)
heading('Token Usage')
para('The token must be appended as cdntoken query parameter to ALL requests to cdnedgch2.azamtvltd.co.tz. Without it, the CDN returns 403 Forbidden.')

// =================== 8. DRM FLOW ===================
doc.addPage()
title('8. DASH/DRM Flow - Azam TV Channels')
heading('Step-by-Step')
para('1. VideoPlayer fetches cdntoken from RTDB')
para('2. Shaka Player is configured with ClearKey (KID:KEY pair)')
para('3. MPD is requested through proxy: /api/proxy/B64(mpdUrl)?cdntoken=JWT')
para('4. Proxy fetches MPD from CDN with ?cdntoken=JWT appended')
para('5. Proxy strips Widevine/PlayReady/Nagra ContentProtection from MPD')
para('6. Proxy rewrites SegmentTemplate URLs to: /api/proxy/B64(cdnBase)/template-path?cdntoken=JWT')
para('7. Proxy returns modified MPD to Shaka')
para('8. Shaka parses MPD, finds only mp4protection with default_KID')
para('9. Shaka uses ClearKey to decrypt (KID:KEY from player config)')
para('10. Shaka requests init segments: /api/proxy/B64(cdnBase)/channel-reprId-p=X-init.mp4?cdntoken=JWT')
para('11. Proxy decodes B64 to get CDN base URL, appends segment path + cdntoken, fetches from CDN')
para('12. Shaka requests media segments: /api/proxy/B64(cdnBase)/channel-reprId-p=X-time.mp4?cdntoken=JWT')
para('13. Shaka decrypts segments using ClearKey and renders video')

// =================== 9. HLS FLOW ===================
title('9. HLS Flow - Free Channels')
para('HLS channels work through the same proxy but without DRM:')
para('1. HLS.js loads m3u8 through proxy')
para('2. Proxy rewrites all segment URLs in the playlist to proxy URLs')
para('3. HLS.js requests segments through proxy')
para('4. Proxy fetches and passes through segments')

// =================== 10. CLEARKEY ===================
doc.addPage()
title('10. ClearKey Decryption Details')
para('Azam TV DASH streams are encrypted with MPEG-CENC (Common Encryption). The MPD contains multiple ContentProtection schemes but we only use ClearKey.')
doc.moveDown(0.3)
heading('How ClearKey Works')
para('1. The MPD contains <ContentProtection schemeIdUri="urn:mpeg:dash:mp4protection:2011" value="cenc" cenc:default_KID="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"/>')
para('2. The default_KID identifies the encryption key ID (UUID format with hyphens)')
para('3. In our player config, we provide the KID (without hyphens) and its corresponding 128-bit key')
para('4. Shaka Player uses the W3C ClearKey API to decrypt segments')
para('5. The browser\'s EME (Encrypted Media Extensions) handles decryption')
doc.moveDown(0.3)
heading('KID Format Conversion')
para('MPD format: c31df160-0afc-3379-9eca-c543331803f2 (UUID with hyphens)')
para('ClearKey format: c31df1600afc33799ecac543331803f2 (hex without hyphens)')
para('Key format: dd2101530e222f545997d4c553787f85 (128-bit hex string)')

// =================== 11. PATH-BASED PROXY ===================
title('11. Path-Based Proxy URLs')
para('We use path-based proxy URLs instead of query-string URLs to avoid issues with = characters in DASH representation IDs (e.g., mp4a_160000_swa=20000).')
doc.moveDown(0.2)
heading('Why Query Strings Fail')
para('DASH representation IDs contain = characters. In a URL like /api/proxy?url=...swa=20000..., the = breaks query string parsing. The browser treats swa=20000 as a separate parameter instead of part of the url value.')
doc.moveDown(0.2)
heading('Path-Based Solution')
para('URL format: /api/proxy/B64(CDN_BASE_URL)/segment-path?cdntoken=TOKEN')
para('The CDN base URL is base64url-encoded and placed in the path. The segment filename (with = and DASH template vars) is appended as a path segment. The = is valid in URL paths.')
doc.moveDown(0.2)
heading('For Manifest URLs (m3u8, mpd)')
para('URL format: /api/proxy/B64(FULL_URL)?cdntoken=TOKEN')
para('The entire URL is base64url-encoded as a single path segment.')

// =================== 12. VERCEL CONFIG ===================
doc.addPage()
title('12. Vercel Configuration')
code(`{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "installCommand": "npm install",
  "framework": "vite",
  "rewrites": [
    { "source": "/api/proxy/(.*)", "destination": "/api/proxy" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}`)
para('The first rewrite sends all /api/proxy/* requests (including path-based URLs) to the edge function. The second rewrite is for SPA client-side routing.')

// =================== 13. DEPLOYMENT ===================
title('13. Deployment Steps')
para('1. Clone the repository')
para('2. Run: npm install')
para('3. Run: npm run build')
para('4. Deploy: npx vercel deploy --prod --yes')
para('5. The app is live at: https://revontech-player.vercel.app')
doc.moveDown(0.3)
heading('Important Notes')
bullet('Vercel Edge Functions run globally with low latency')
bullet('The cdntoken JWT has IP-based restrictions but Vercel edge IPs work')
bullet('The cdntoken JWT expires ~2026 but can be refreshed from RTDB')
bullet('git push does NOT trigger rebuilds; must use npx vercel deploy --prod --yes')

// =================== 14. CHANNEL REFERENCE ===================
doc.addPage()
title('14. Azam TV Channel Reference')
heading('DRM Channels (DASH + ClearKey)')
doc.moveDown(0.2)
channelRow('Azam Sport 1', 'c31df1600afc33799ecac543331803f2', 'dd2101530e222f545997d4c553787f85', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamSport1/DASH/AzamSport1.mpd')
channelRow('Azam Sport 2', '739e7499125b31cc9948da8057b84cf9', '1b7d44d798c351acc02f33ddfbb7682a', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamSport2/DASH/AzamSport2.mpd')
channelRow('Azam Sport 3', '2f12d7b889de381a9fb5326ca3aa166d', '51c2d733a54306fdf89acd4c9d4f6005', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamSport3/DASH/AzamSport3.mpd')
channelRow('Azam Sport 4', '1606cddebd3c36308ec5072350fb790a', '04ece212a9201531afdd91c6f468e0b3', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamSport4/DASH/AzamSport4.mpd')
channelRow('Azam One', 'b5cbe1bb5acf3c7f9995be428245cfcd', '89f1188a11e5e000d4443eb27ca378e1', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamOne/DASH/AzamOne.mpd')
channelRow('Azam Two', '3b92b644635f3bad9f7d09ded676ec47', 'd012a9d5834f69be1313d4864d150a5f', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/AzamTwo/DASH/AzamTwo.mpd')
channelRow('Sinema Zetu', 'd628ae37a8f0336b970f250d9699461e', '1194c3d60bb494aabe9114ca46c2738e', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/SinemaZetu/DASH/SinemaZetu.mpd')
channelRow('KIX Movies', 'a7e155b282f33335ae8d553f169f443c', 'c3fdcfd5d509f1ed8550d76a525e34e5', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/KIXMovies/DASH/KIXMovies.mpd')
channelRow('Cheka Plus TV', '4dce7643f03c3327832b657d74056b6b', '8b8675b9d2ff24dd7c7619d86a698231', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/ChekaPlusTV/DASH/ChekaPlusTV.mpd')
channelRow('Zamaradi TV', 'f956e7bf1000356fa2e8d472ab16f605', 'e1251dfc8cdf06f5a2fc2e05ee693120', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/ZamaradiTV/DASH/ZamaradiTV.mpd')
channelRow('Wasafi TV', '8714fe102679348e9c76cfd315dacaa0', 'a8b86ceda831061c13c7c4c67bd77f8e', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/WasafiTV/DASH/WasafiTV.mpd')
channelRow('Crown TV', 'e3eb6e0656ec3c22aa308aaa3f82c565', 'a7634d6defd2c255135095c45bc442fb', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/CrownTv/DASH/CrownTv.mpd')
channelRow('UTV', '31b8fc6289fe3ca698588a59d845160c', 'f8c4e73f419cb80db3bdf4a974e31894', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/UTV/DASH/UTV.mpd')
channelRow('ZBC', 'e91fec140bc5316f919b4dc9c16287d7', '79884fad0dbfcdc43d3e33c82a1f1cfa', 'https://cdnedgch2.azamtvltd.co.tz/live/eds/ZBC/DASH/ZBC.mpd')
channelRow('Baby TV', '7556319f3ce54d51b955fa0887ee7388', 'd36a3893e796b5934d17fd866f133a82', 'https://cache07.zapitv.com/live/eds_c2/BABYTV/dash_live_ez/BABYTV.mpd')

doc.moveDown(0.5)
heading('HLS Channels (No DRM)')
bullet('WWE, ESPN 2, Dodoma, Abood TV, Trace Urban, Russia Today, ABC News, CNN, Sky News, Cartoon Network, CBEEBIES, Tanzania Safari, TBC 1, TBC 2, OHA TV, Nat Geo')

// =================== 15. TROUBLESHOOTING ===================
doc.addPage()
title('15. Troubleshooting')
heading('Video shows black screen / 0:00')
para('Most likely: ClearKey configuration wrong. Verify KID and Key match the MPD default_KID. The KID in api.ts must match the cenc:default_KID in the MPD (without hyphens).')
doc.moveDown(0.2)
heading('Segments return 403 Forbidden')
para('The cdntoken JWT has expired or the IP restriction is blocking. Try fetching a fresh token from the RTDB endpoint.')
doc.moveDown(0.2)
heading('MPD load fails')
para('Check that the proxy is correctly fetching the MPD from the CDN. Verify cdntoken is being appended for Azam TV domains. Check Vercel logs for upstream errors.')
doc.moveDown(0.2)
heading('Widevine error in console')
para('The proxy must strip Widevine, PlayReady, and Nagra ContentProtection elements from the MPD, leaving only mp4protection. Also strip all cenc:pssh elements. If these are present, the browser may try Widevine instead of ClearKey.')
doc.moveDown(0.2)
heading('Segment 403 on Azam TV')
para('Ensure cdntoken is being passed to ALL segment requests. The path-based proxy URL format must include cdntoken as a query parameter. Verify the proxy detects azamtvltd.co.tz as a CDN that needs cdntoken.')
doc.moveDown(0.2)
heading('DASH template URLs not resolving')
para('Representation IDs with = characters (e.g., mp4a_160000_swa=20000) break query string parsing. Use path-based proxy URLs instead of query-string URLs. The format /api/proxy/B64(CDN_BASE)/segment-path?cdntoken=TOKEN puts = in the path where it is safe.')
doc.moveDown(0.2)
heading('CORS errors')
para('The proxy adds Access-Control-Allow-Origin: * headers to all responses. If CORS errors persist, check that the Origin/Referer headers are set correctly for Azam TV CDN requests.')
doc.moveDown(0.2)
heading('cdntoken JWT expired')
para('The JWT has an exp claim. When it expires, fetch a new one from: https://tweve-stream-default-rtdb.firebaseio.com/tokens/global.json')

doc.end()
stream.on('finish', () => {
  console.log(`PDF saved to: ${outPath}`)
})