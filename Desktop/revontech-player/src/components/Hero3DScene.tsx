import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Channel } from '../lib/types'

interface Props {
  active?: Channel
  screenOn: boolean
  pressing: boolean
  pressId: number
  onPressStart: () => void
  onChannelShown: (channel?: Channel) => void
}

interface Runtime {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  screen: THREE.Mesh
  screenFadeMaterial: THREE.MeshBasicMaterial
  screenFadeTarget: number
  remote: THREE.Group
  thumb: THREE.Group
  pressButton: THREE.Mesh
  led: THREE.Mesh
  warm: THREE.PointLight
  renderer: THREE.WebGLRenderer
  screenOn: boolean
  pressing: boolean
  pressPhase: number
  frameId: number
    paint: (channel: Channel | undefined, on: boolean) => void
    logoPlane: THREE.Mesh
    logoMaterial: THREE.MeshBasicMaterial
  }

function material(color: string, roughness = 0.72, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...extra })
}

function makeScreenTexture(channel: Channel | undefined, on: boolean, onReady: (texture: THREE.CanvasTexture) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 640
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 1024, 640)
  gradient.addColorStop(0, on ? '#202634' : '#071018')
  gradient.addColorStop(1, on ? '#624034' : '#020507')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 1024, 640)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4

  if (on && channel) {
    drawHud(ctx, channel)
  }

  if (!on) {
    ctx.fillStyle = 'rgba(0,0,0,.42)'
    ctx.fillRect(0, 0, 1024, 640)
    ctx.fillStyle = '#9d7564'
    ctx.font = '700 35px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('PRESS REMOTE', 512, 342)
    texture.needsUpdate = true
    onReady(texture)
    return texture
  }

  if (on && channel?.iconUrl) {
    // Logo is drawn on a separate rotating plane — skip here
    texture.needsUpdate = true
    onReady(texture)
  } else if (on) {
    ctx.fillStyle = '#f6eee6'
    ctx.font = '700 58px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('KITONGA TV', 512, 330)
    texture.needsUpdate = true
    onReady(texture)
  }

  return texture
}

function makeLogoTexture(channel: Channel | undefined, onReady: (texture: THREE.CanvasTexture | null) => void) {
  if (!channel?.iconUrl) { onReady(null); return }
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    const scale = Math.min(512 / img.width, 512 / img.height) * 0.85
    const w = img.width * scale
    const h = img.height * scale
    ctx.clearRect(0, 0, 512, 512)
    ctx.drawImage(img, (512 - w) / 2, (512 - h) / 2, w, h)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    onReady(texture)
  }
  img.onerror = () => onReady(null)
  const b64 = btoa(channel.iconUrl).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  img.src = `/api/proxy/${b64}`
}

function drawHud(ctx: CanvasRenderingContext2D, channel: Channel) {
  ctx.fillStyle = 'rgba(5,7,10,.82)'
  ctx.fillRect(0, 560, 1024, 80)
  ctx.fillStyle = '#ed624b'
  ctx.beginPath()
  ctx.arc(54, 600, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'left'
  ctx.font = '800 24px system-ui, sans-serif'
  ctx.fillText('LIVE', 82, 609)
  ctx.font = '800 24px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(channel.name.toUpperCase().slice(0, 28), 984, 609)
  ctx.fillStyle = '#e5573f'
  ctx.fillRect(0, 633, 1024, 7)
}

export default function Hero3DScene({ active, screenOn, pressing, pressId, onPressStart, onChannelShown }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const runtimeRef = useRef<Runtime | null>(null)
  const onPressStartRef = useRef(onPressStart)
  const onChannelShownRef = useRef(onChannelShown)
  const pressIdRef = useRef(pressId)
  const activeRef = useRef(active)
  const screenOnRef = useRef(screenOn)
  onPressStartRef.current = onPressStart
  onChannelShownRef.current = onChannelShown
  activeRef.current = active
  screenOnRef.current = screenOn

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#101216')
    scene.fog = new THREE.Fog('#101216', 11, 23)
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60)
    camera.position.set(0.1, 3.4, 10.55)
    camera.lookAt(0.1, 3.04, 0)

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.42
    renderer.domElement.className = 'three-canvas'
    renderer.domElement.setAttribute('aria-hidden', 'true')
    host.appendChild(renderer.domElement)

    scene.add(new THREE.HemisphereLight('#d6d2d0', '#1b1718', 2.4))
    const key = new THREE.DirectionalLight('#ffe1c3', 3.1)
    key.position.set(-4.5, 9, 7)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.left = -9
    key.shadow.camera.right = 9
    key.shadow.camera.top = 10
    key.shadow.camera.bottom = -7
    key.shadow.bias = -0.0003
    scene.add(key)
    const warm = new THREE.PointLight('#ed7657', 12, 12, 2)
    warm.position.set(4.25, 3.5, 1.4)
    scene.add(warm)
    const fill = new THREE.PointLight('#729a98', 8, 12, 2)
    fill.position.set(-5, 4.6, 3)
    scene.add(fill)
    const faceKey = new THREE.PointLight('#f0bc8d', 20, 7, 2)
    faceKey.position.set(-3.2, 5.15, 4.7)
    scene.add(faceKey)
    const faceFill = new THREE.PointLight('#e9b184', 11, 6, 2)
    faceFill.position.set(-1.0, 4.5, 3.8)
    scene.add(faceFill)
    const rim = new THREE.PointLight('#ffb27a', 40, 5.5, 2)
    rim.position.set(-0.8, 4.6, -1.75)
    scene.add(rim)
    // Soft character fill so the avatar's face and clothing stay readable in the hero.
    const characterFill = new THREE.PointLight('#ffd8c2', 18, 6, 2)
    characterFill.position.set(-2.2, 4.3, 3.2)
    scene.add(characterFill)
    // Dedicated face fill: keeps the deep Black skin tone readable without flattening it.
    const faceLift = new THREE.PointLight('#ffe8d8', 72, 4.2, 2)
    faceLift.position.set(-1.45, 4.5, 3.2)
    scene.add(faceLift)
    // Narrow TV-side fill reveals the facial planes without lifting the skin to a light brown.
    const faceRight = new THREE.PointLight('#ffd7c2', 26, 3.4, 2)
    faceRight.position.set(-0.8, 4.2, 2.9)
    scene.add(faceRight)
    const portraitFront = new THREE.DirectionalLight('#ffe5d2', 2.8)
    portraitFront.position.set(0.5, 6, 8)
    portraitFront.target.position.set(-2.2, 3.6, 0.15)
    scene.add(portraitFront)
    scene.add(portraitFront.target)
    const portrait = new THREE.SpotLight('#ffd0a6', 240, 12, 0.64, 1, 1.4)
    portrait.position.set(-3.8, 7.2, 6.4)
    portrait.target.position.set(-2.2, 3.1, 0.15)
    portrait.castShadow = true
    portrait.shadow.mapSize.set(1024, 1024)
    portrait.shadow.bias = -0.0004
    scene.add(portrait)
    scene.add(portrait.target)

    const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 16), material('#202228', 0.96))
    wall.position.set(0, 5, -3.1)
    wall.receiveShadow = true
    scene.add(wall)
    // Warm walnut slats give the dark room depth and a premium architectural frame.
    const slatMaterial = material('#2d241f', 0.74)
    for (let i = -15; i <= 15; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.1, 7.4, 0.05), slatMaterial)
      slat.position.set(i * 0.3, 3.7, -3.04)
      slat.castShadow = true
      slat.receiveShadow = true
      scene.add(slat)
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), material('#171719', 0.84))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = 0
    floor.receiveShadow = true
    scene.add(floor)
    const floorLine = new THREE.Mesh(new THREE.BoxGeometry(30, 0.04, 0.06), material('#5a4440', 0.66, { emissive: '#41251f', emissiveIntensity: 0.4 }))
    floorLine.position.set(0, 0.03, -2.98)
    scene.add(floorLine)

    // Premium modern lounge chair in warm saddle leather.
    const chair = new THREE.Group()
    chair.position.set(-2.12, 0, -0.1)
    chair.scale.set(0.93, 0.96, 0.93)
    scene.add(chair)
    const saddle = material('#6a4230', 0.68)
    const saddleDeep = material('#4b2e23', 0.76)
    const saddleEdge = material('#7b513b', 0.6)
    const walnut = material('#3a261c', 0.52)
    const brass = material('#a77947', 0.32, { metalness: 0.65 })
    const darkMetal = material('#29272a', 0.56, { metalness: 0.38 })
    const rounded = (w: number, h: number, d: number, r: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, r), m)
      mesh.castShadow = true
      mesh.receiveShadow = true
      return mesh
    }
    const seatFrame = rounded(2.62, 0.38, 2.16, 0.13, saddleDeep)
    seatFrame.position.set(0, 0.94, 0.35)
    chair.add(seatFrame)
    const seatCushion = rounded(2.38, 0.34, 1.92, 0.15, saddle)
    seatCushion.position.set(0, 1.17, 0.4)
    seatCushion.rotation.x = -0.025
    chair.add(seatCushion)
    const backFrame = rounded(2.42, 1.98, 0.36, 0.15, saddleDeep)
    backFrame.position.set(0, 2.13, -0.53)
    backFrame.rotation.x = -0.13
    chair.add(backFrame)
    const backCushion = rounded(2.16, 1.74, 0.24, 0.11, saddle)
    backCushion.position.set(0, 2.14, -0.29)
    backCushion.rotation.x = -0.13
    chair.add(backCushion)
    const lumbar = new THREE.Mesh(new RoundedBoxGeometry(1.45, 0.58, 0.24, 5, 0.12), material('#7b4a34', 0.82))
    lumbar.position.set(0, 1.82, -0.13)
    lumbar.rotation.x = -0.1
    lumbar.castShadow = true
    lumbar.receiveShadow = true
    chair.add(lumbar)
    // Horizontal channel seams give the back a tailored, upholstered read.
    for (const y of [1.48, 1.78, 2.08, 2.38, 2.68]) {
      const seam = rounded(2.14, 0.022, 0.018, 0.01, saddleEdge)
      seam.position.set(0, y, -0.163)
      seam.rotation.x = -0.13
      chair.add(seam)
    }
    for (const side of [-1, 1]) {
      const armBase = rounded(0.34, 0.46, 1.8, 0.11, saddleDeep)
      armBase.position.set(side * 1.27, 1.32, 0.34)
      chair.add(armBase)
      const armPad = rounded(0.46, 0.16, 1.58, 0.08, saddle)
      armPad.position.set(side * 1.26, 1.58, 0.33)
      chair.add(armPad)
      for (const z of [-0.39, 1.02]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.075, 0.84, 18), walnut)
        leg.position.set(side * 0.92, 0.45, z)
        leg.rotation.z = side * 0.08
        leg.castShadow = true
        chair.add(leg)
        const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.055, 18), brass)
        ferrule.position.set(side * 0.955, 0.08, z)
        chair.add(ferrule)
      }
    }
    // Woven rug anchors the seating group and catches the room shadows.
    const rug = new THREE.Mesh(new RoundedBoxGeometry(7.1, 0.035, 4.45, 4, 0.18), material('#3d3632', 0.98))
    rug.position.set(-1.45, 0.035, 0.55)
    rug.receiveShadow = true
    scene.add(rug)

    // The remote is held upright in his hand, with the grip emerging from the
    // cuff at the end of his crossed forearm.
    const remote = new THREE.Group()
    remote.name = 'remote-control'
    remote.visible = true
    remote.position.set(-1.03, 2.9, 1.62)
    remote.rotation.set(-0.11, 0.22, -0.2)
    remote.scale.setScalar(2.2)
    scene.add(remote)
    const remoteHitVolume = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 12, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    )
    remoteHitVolume.name = 'remote-hit-volume'
    remote.add(remoteHitVolume)
    const remoteBody = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.155, 0.024, 2, 4, 2), material('#070708', 0.82, { metalness: 0 }))
    remoteBody.castShadow = true
    remote.add(remoteBody)
    const remoteFace = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.128, 0.005), material('#0b0b0d', 0.85, { metalness: 0 }))
    remoteFace.position.z = 0.0145
    remote.add(remoteFace)
    const remoteLed = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 8), material('#e45b46', 0.24, { emissive: '#e45b46', emissiveIntensity: 0.2 }))
    remoteLed.position.set(0, 0.058, 0.018)
    remote.add(remoteLed)
    const buttonMat = material('#c8372a', 0.3, { emissive: '#8f2219', emissiveIntensity: 0.35, toneMapped: false })
    const powerButtonMat = material('#e5573f', 0.3, { emissive: '#c63d2b', emissiveIntensity: 0.6 })
    const pressButton = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 16), powerButtonMat)
    pressButton.rotation.x = Math.PI / 2
    pressButton.position.set(0, 0.045, 0.018)
    remote.add(pressButton)
    for (let i = 0; i < 3; i++) {
      const button = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.004, 12), buttonMat)
      button.rotation.x = Math.PI / 2
      button.position.set(0, 0.018 - i * 0.024, 0.018)
      remote.add(button)
    }

    // A modeled gripping hand makes the remote read as held rather than balanced
    // on the crossed arms. The palm sits behind the body, the four fingers curl
    // over the right edge, and the thumb reaches the face from the left.
    const skin = material('#24120b', 0.62)
    const nail = material('#170b06', 0.86)
    const hand = new THREE.Group()
    hand.name = 'remote-hand'
    remote.add(hand)
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), skin)
    palm.scale.set(0.034, 0.038, 0.018)
    palm.position.set(-0.012, -0.06, -0.045)
    palm.rotation.z = 0.04
    palm.castShadow = true
    palm.receiveShadow = true
    hand.add(palm)
    const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.025, 5, 14), skin)
    wrist.scale.set(1, 1, 0.85)
    wrist.position.set(-0.028, -0.105, -0.06)
    wrist.rotation.set(0.32, 0, 0.6)
    wrist.castShadow = true
    wrist.receiveShadow = true
    hand.add(wrist)
    const tube = (points: [number, number, number][], radius: number, mat: THREE.Material, parent: THREE.Object3D) => {
      const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, radius, 9, false), mat)
      mesh.castShadow = true
      mesh.receiveShadow = true
      parent.add(mesh)
      return mesh
    }
    const limb = (a: [number, number, number], b: [number, number, number], radius: number, mat: THREE.Material, parent: THREE.Object3D) => {
      const start = new THREE.Vector3(...a)
      const end = new THREE.Vector3(...b)
      const direction = end.clone().sub(start)
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, direction.length(), 5, 12), mat)
      mesh.position.copy(start).add(end).multiplyScalar(0.5)
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
      mesh.castShadow = true
      mesh.receiveShadow = true
      parent.add(mesh)
      return mesh
    }
    const fingers = [
      { y: -0.022, radius: 0.0087 },
      { y: -0.043, radius: 0.009 },
      { y: -0.063, radius: 0.0086 },
      { y: -0.081, radius: 0.008 },
    ]
    for (const finger of fingers) {
      tube([
        [0.014, finger.y + 0.004, -0.038],
        [0.04, finger.y + 0.001, -0.024],
        [0.051, finger.y, 0.003],
        [0.038, finger.y, 0.025],
        [0.017, finger.y - 0.001, 0.033],
      ], finger.radius, skin, hand)
      const fingerNail = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), nail)
      fingerNail.scale.set(0.0065, 0.005, 0.0015)
      fingerNail.position.set(0.015, finger.y + 0.008, 0.035)
      fingerNail.rotation.z = -0.28
      hand.add(fingerNail)
    }
    const thumb = new THREE.Group()
    thumb.name = 'remote-thumb'
    thumb.position.set(-0.038, -0.058, -0.005)
    hand.add(thumb)
    // Segmented, tapered thumb with a knuckle so it reads as a thumb rather
    // than a smooth lever lying across the keypad.
    limb([0, 0, 0], [0.002, 0.028, 0.014], 0.0145, skin, thumb)
    limb([0.002, 0.028, 0.014], [0.019, 0.058, 0.03], 0.0125, skin, thumb)
    limb([0.019, 0.058, 0.03], [0.042, 0.088, 0.039], 0.0105, skin, thumb)
    const thumbJoint = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), skin)
    thumbJoint.scale.setScalar(0.0128)
    thumbJoint.position.set(0.002, 0.028, 0.014)
    thumb.add(thumbJoint)
    // The thumb nail sits on the power button, angled toward the camera.
    const thumbNail = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), nail)
    thumbNail.scale.set(0.0085, 0.0095, 0.0018)
    thumbNail.position.set(0.043, 0.089, 0.043)
    thumbNail.rotation.set(0.15, -0.35, -0.5)
    thumb.add(thumbNail)
    // Knuckle bumps along the right edge connect the fingertips visually.
    for (let i = 0; i < 4; i++) {
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), skin)
      knuckle.scale.set(0.011, 0.009, 0.009)
      knuckle.position.set(0.048, -0.011 - i * 0.021, 0.002)
      hand.add(knuckle)
    }

    let disposed = false
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const scanBase = { x: 0, y: 0, rotationY: 0 }
    let scanReady = false
    const scanBones: { head?: THREE.Bone; neck?: THREE.Bone; chest?: THREE.Bone; spine?: THREE.Bone } = {}
    const scanRest = new Map<THREE.Bone, THREE.Quaternion>()

    // Photoreal scanned person: real skin pores, clothing folds and hair geometry.
    const scanPerson = new THREE.Group()
    scanPerson.name = 'scanned-person'
    scanPerson.rotation.y = 0.32
    scene.add(scanPerson)
    const loadScan = (url: string, isFallback = false) => new GLTFLoader().load(url, (gltf) => {
      if (disposed) return
      const model = gltf.scene
      model.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true
          object.receiveShadow = true
          const mats = Array.isArray(object.material) ? object.material : [object.material]
          mats.forEach((mat) => {
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.envMapIntensity = 0.5
              mat.roughness = Math.max(mat.roughness, 0.7)
              mat.metalness = 0
            }
          })
        }
        if (object instanceof THREE.Bone) {
          const name = object.name.toLowerCase()
          if (name === 'head' || name === 'neck' || name === 'chest' || name === 'spine') {
            scanBones[name] = object
            scanRest.set(object, object.quaternion.clone())
          }
        }
      })
      scanPerson.add(model)
      scanPerson.updateMatrixWorld(true)
      // The scan's arms are part of its fixed crossed pose, so keep the remote
      // in that hand and let it travel with the torso when he presses.
      const box = new THREE.Box3().setFromObject(scanPerson)
      const height = Math.max(box.max.y - box.min.y, 0.001)
      scanPerson.scale.setScalar(4.0 / height)
      scanPerson.updateMatrixWorld(true)
      const scaled = new THREE.Box3().setFromObject(scanPerson)
      const center = scaled.getCenter(new THREE.Vector3())
      scanPerson.position.x += -1.15 - center.x
      scanPerson.position.z += 1.12 - center.z
      scanPerson.position.y += -scaled.min.y
      scanPerson.updateMatrixWorld(true)
      scanBase.x = scanPerson.position.x
      scanBase.y = scanPerson.position.y
      scanBase.rotationY = scanPerson.rotation.y
      if (scanBones.chest) {
        scanPerson.updateMatrixWorld(true)
        scanBones.chest.updateMatrixWorld(true)
        scanBones.chest.attach(remote)
        remote.userData.homePosition = remote.position.clone()
        remote.userData.homeRotation = remote.rotation.clone()
      }
      scanReady = true
    }, undefined, (error) => {
      if (!isFallback) {
        loadScan('/models/african-scan-dark.glb', true)
      } else {
        console.warn('Could not load the scanned person.', error)
      }
    })
    loadScan('/models/african-scan-rigged.glb')

    // The TV is angled just enough to feel dimensional while keeping its screen legible.
    const tv = new THREE.Group()
    tv.position.set(3.26, 0.38, -0.08)
    tv.rotation.y = -0.045
    scene.add(tv)
    const bezel = material('#17191f', 0.28, { metalness: 0.58 })
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.7, 2.68, 0.26), bezel)
    frame.position.set(0, 2.72, 0)
    frame.castShadow = true
    frame.receiveShadow = true
    tv.add(frame)
    const screenMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 2.16), screenMaterial)
    screen.name = 'channel-screen'
    screen.position.set(0, 2.76, 0.139)
    tv.add(screen)

    // Rotating logo plane — sits just in front of the TV screen
    const logoMaterial = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, opacity: 0 })
    const logoPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), logoMaterial)
    logoPlane.name = 'logo-plane'
    logoPlane.position.set(0, 2.76, 0.16)
    logoPlane.visible = false
    tv.add(logoPlane)

    const screenFadeMaterial = new THREE.MeshBasicMaterial({ color: '#05070a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
    const screenFade = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 2.16), screenFadeMaterial)
    screenFade.name = 'screen-fade'
    screenFade.position.set(0, 2.76, 0.15)
    screenFade.renderOrder = 1
    tv.add(screenFade)
    const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), material('#e5573f', 0.24, { emissive: '#e5573f', emissiveIntensity: 0.8 }))
    indicator.name = 'power-led'
    indicator.position.set(1.54, 1.48, 0.145)
    tv.add(indicator)
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.34, 0.3), material('#27292e', 0.34, { metalness: 0.4 }))
    stand.position.set(0, 1.27, 0)
    tv.add(stand)
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.78), material('#24262b', 0.34, { metalness: 0.46 }))
    base.position.set(0, 1.08, 0.02)
    base.castShadow = true
    tv.add(base)
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.55, 1.12), material('#302621', 0.62))
    cabinet.position.set(0, 0.47, -0.08)
    cabinet.castShadow = true
    cabinet.receiveShadow = true
    tv.add(cabinet)
    for (const x of [-1.82, 1.82]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.42, 10), darkMetal)
      foot.position.set(x, 0.21, 0.08)
      tv.add(foot)
    }

    // Floor shadow catcher plus a few understated room details.
    const sideTable = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.63, 0.13, 32), material('#312722', 0.56))
    sideTable.position.set(-4.6, 1.13, 0.1)
    sideTable.castShadow = true
    scene.add(sideTable)
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.58, 18), material('#9b654d', 0.4))
    vase.position.set(-4.6, 1.47, 0.05)
    vase.castShadow = true
    scene.add(vase)
    const stemMat = material('#5b8065', 0.82)
    for (const [x, y, z, rx, rz] of [[-4.78, 1.98, 0.03, -0.4, -0.55], [-4.43, 2.02, 0.02, 0.42, 0.6], [-4.66, 2.15, 0, -0.55, 0.18]] as const) {
      const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.56, 3, 6), stemMat)
      stem.position.set(x, y, z)
      stem.rotation.z = rz
      stem.rotation.x = rx
      scene.add(stem)
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), material('#557960', 0.78))
      leaf.scale.set(1.65, 0.52, 0.34)
      leaf.position.set(x + rz * 0.36, y + 0.22, z)
      leaf.rotation.z = rz
      scene.add(leaf)
    }

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const onPointerDown = (event: PointerEvent) => {
      if (!runtimeRef.current) return
      const rect = renderer.domElement.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return
      const target = event.target instanceof Element ? event.target : null
      if (target && target !== renderer.domElement && !renderer.domElement.contains(target) && target.closest('a, button, input, select, textarea, [role="button"]')) return
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObject(remote, true)
      const projected = remote.position.clone()
      remote.parent?.localToWorld(projected)
      projected.project(camera)
      const clickDistance = Math.hypot(pointer.x - projected.x, pointer.y - projected.y)
      if (hits.length || clickDistance < 0.18) {
        event.preventDefault()
        onPressStartRef.current()
      }
    }
    // The copy column overlays the scene, so listen at the window to keep the armrest remote clickable.
    window.addEventListener('pointerdown', onPointerDown, true)
    let frameId = 0
    let lastTime = 0
    let previousFrameTime = 0
    const scanEuler = new THREE.Euler()
    const scanQuat = new THREE.Quaternion()
    const poseBone = (bone: THREE.Bone | undefined, x: number, y: number, z: number) => {
      if (!bone) return
      const rest = scanRest.get(bone)
      if (!rest) return
      bone.quaternion.copy(rest).multiply(scanQuat.setFromEuler(scanEuler.set(x, y, z, 'YXZ')))
    }
    const animate = (time: number) => {
      frameId = window.requestAnimationFrame(animate)
      if (runtimeRef.current) runtimeRef.current.frameId = frameId
      const elapsed = time * 0.001
      const activeRuntime = runtimeRef.current
      const delta = previousFrameTime ? Math.min((time - previousFrameTime) * 0.001, 0.05) : 1 / 60
      previousFrameTime = time
      if (time - lastTime < 30 && !activeRuntime?.pressing && !activeRuntime?.screenOn) return
      lastTime = time
      if (!activeRuntime) return
      const pressTarget = activeRuntime.pressing ? 1 : 0
      const pressEase = 1 - Math.exp(-delta / (pressTarget ? 0.1 : 0.11))
      activeRuntime.pressPhase += (pressTarget - activeRuntime.pressPhase) * pressEase
      const press = activeRuntime.pressPhase
      if (scanReady && !reduceMotion) {
        // The rig keeps his feet planted while the upper body breathes and his gaze drifts.
        const breath = Math.sin(elapsed * 1.18)
        const sway = Math.sin(elapsed * 0.42)
        const gaze = Math.sin(elapsed * 0.29) * 0.72 + Math.sin(elapsed * 0.11 + 1.4) * 0.28
        const nod = Math.sin(elapsed * 0.63 + 0.7)
        scanPerson.position.x = scanBase.x
        scanPerson.position.y = scanBase.y
        scanPerson.rotation.y = scanBase.rotationY
        scanPerson.rotation.z = 0
        poseBone(scanBones.spine, breath * 0.004 + press * 0.018, sway * 0.008 + 0.004, sway * 0.005)
        poseBone(scanBones.chest, breath * 0.009 + press * 0.03, sway * 0.014 + 0.008 + press * 0.045, sway * 0.007)
        poseBone(scanBones.neck, -press * 0.007 + breath * 0.003, 0.024 + gaze * 0.022 + press * 0.017, gaze * 0.006 - sway * 0.004)
        poseBone(scanBones.head, nod * 0.024 + press * 0.015, 0.09 + gaze * 0.06 + press * 0.034, Math.sin(elapsed * 0.49) * 0.01 - sway * 0.006)
      }
      const homePosition = activeRuntime.remote.userData.homePosition as THREE.Vector3 | undefined
      const homeRotation = activeRuntime.remote.userData.homeRotation as THREE.Euler | undefined
      if (homePosition && homeRotation) {
        activeRuntime.remote.position.copy(homePosition)
        activeRuntime.remote.rotation.copy(homeRotation)
        activeRuntime.remote.position.y -= press * 0.007
        activeRuntime.remote.position.z += press * 0.006
        activeRuntime.remote.rotation.z += press * 0.035
        activeRuntime.remote.rotation.x += press * 0.018
      }
      // The thumb rolls into the keypad as the hand makes the press.
      activeRuntime.thumb.rotation.x = -press * 0.075
      activeRuntime.thumb.rotation.z = press * 0.035
      pressButton.position.z = 0.018 - 0.0035 * press
      if (activeRuntime.led.material instanceof THREE.MeshStandardMaterial) {
        activeRuntime.led.material.emissiveIntensity = activeRuntime.pressing ? 2.2 : (activeRuntime.screenOn ? 1.1 : 0.3)
      }
      activeRuntime.warm.intensity = activeRuntime.screenOn ? 17 : 9
      const fadeEase = 1 - Math.exp(-delta / 0.07)
      activeRuntime.screenFadeMaterial.opacity += (activeRuntime.screenFadeTarget - activeRuntime.screenFadeMaterial.opacity) * fadeEase
      if (Math.abs(activeRuntime.screenFadeTarget - activeRuntime.screenFadeMaterial.opacity) < 0.004) {
        activeRuntime.screenFadeMaterial.opacity = activeRuntime.screenFadeTarget
      }
      renderer.render(scene, camera)
    }
    const resize = () => {
      const rect = host.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      camera.aspect = rect.width / rect.height
      const mobile = rect.width < 620
      camera.position.set(mobile ? 0.55 : 0.5, mobile ? 3.5 : 3.05, mobile ? 11.6 : 10.5)
      camera.lookAt(mobile ? 0.65 : 0.5, mobile ? 3.35 : 2.62, 0)
      camera.fov = mobile ? 40 : 30
      camera.updateProjectionMatrix()
      renderer.setSize(rect.width, rect.height, false)
      renderer.render(scene, camera)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()
    const paint = (channel: Channel | undefined, on: boolean) => {
      const apply = (next: THREE.CanvasTexture) => {
        const current = screenMaterial.map
        screenMaterial.map = next
        screenMaterial.needsUpdate = true
        if (current && current !== next) current.dispose()
        if (!on) {
          screenFadeMaterial.opacity = 0
          if (runtimeRef.current) runtimeRef.current.screenFadeTarget = 0
        } else if (runtimeRef.current?.screenOn && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          screenFadeMaterial.opacity = 0.38
          runtimeRef.current.screenFadeTarget = 0
        }
        renderer.render(scene, camera)
        onChannelShownRef.current(on ? channel : undefined)
      }
      const texture = makeScreenTexture(channel, on, (loadedTexture) => {
        if (runtimeRef.current?.screen === screen && (activeRef.current?.id ?? activeRef.current?.name) === (channel?.id ?? channel?.name) && screenOnRef.current === on) {
          apply(loadedTexture)
        } else {
          loadedTexture.dispose()
        }
      })
      apply(texture)

      // Load rotating logo on the TV screen
      if (on && channel?.iconUrl && runtimeRef.current?.logoPlane) {
        makeLogoTexture(channel, (logoTex) => {
          if (!runtimeRef.current?.logoMaterial || !runtimeRef.current?.logoPlane) return
          const old = runtimeRef.current.logoMaterial.map
          if (logoTex) {
            runtimeRef.current.logoMaterial.map = logoTex
            runtimeRef.current.logoMaterial.opacity = 0
            runtimeRef.current.logoPlane.visible = true
            const fadeIn = () => {
              if (!runtimeRef.current?.logoMaterial) return
              runtimeRef.current.logoMaterial.opacity = Math.min(1, runtimeRef.current.logoMaterial.opacity + 0.05)
              if (runtimeRef.current.logoMaterial.opacity < 1) requestAnimationFrame(fadeIn)
            }
            fadeIn()
          } else {
            runtimeRef.current.logoPlane.visible = false
          }
          runtimeRef.current.logoMaterial.needsUpdate = true
          if (old && old !== logoTex) old.dispose()
        })
      } else if (runtimeRef.current?.logoPlane) {
        runtimeRef.current.logoPlane.visible = false
        runtimeRef.current.logoMaterial.opacity = 0
      }
    }

    runtimeRef.current = { scene, camera, screen, screenFadeMaterial, screenFadeTarget: 0, remote, thumb, pressButton, led: remoteLed, warm, renderer, screenOn: screenOnRef.current, pressing: false, pressPhase: 0, frameId: 0, paint, logoPlane, logoMaterial }
    paint(activeRef.current, screenOnRef.current)
    frameId = window.requestAnimationFrame(animate)
    runtimeRef.current.frameId = frameId

    return () => {
      disposed = true
      window.cancelAnimationFrame(runtimeRef.current?.frameId ?? frameId)
      observer.disconnect()
      window.removeEventListener('pointerdown', onPointerDown, true)
      if (screen.material instanceof THREE.MeshBasicMaterial && screen.material.map) screen.material.map.dispose()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.InstancedMesh) {
          object.geometry.dispose()
          const mats = Array.isArray(object.material) ? object.material : [object.material]
          mats.forEach((mat) => mat.dispose())
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
      runtimeRef.current = null
    }
  }, [])

  useEffect(() => {
    const runtime = runtimeRef.current
    if (!runtime) return
    runtime.paint(active, screenOn)
    runtime.screenOn = screenOn
    if (runtime.led.material instanceof THREE.MeshStandardMaterial) {
      runtime.led.material.emissiveIntensity = runtime.pressing ? 2.2 : (screenOn ? 1.1 : 0.3)
    }
    runtime.warm.intensity = screenOn ? 17 : 9
    runtime.renderer.render(runtime.scene, runtime.camera)
  }, [active, screenOn])

  useEffect(() => {
    const runtime = runtimeRef.current
    if (!runtime) return
    const newPress = pressId !== pressIdRef.current
    pressIdRef.current = pressId
    if (newPress) {
      runtime.pressPhase = 0
    }
    runtime.pressing = pressing
    if (runtime.led.material instanceof THREE.MeshStandardMaterial) {
      runtime.led.material.emissiveIntensity = pressing ? 2.2 : (runtime.screenOn ? 1.1 : 0.3)
    }
    runtime.renderer.render(runtime.scene, runtime.camera)
  }, [pressing, pressId])

  return (
    <div
      ref={hostRef}
      className="three-host"
      role="button"
      tabIndex={0}
      aria-label="3D scene: dark-skinned African man holding a remote in his hand. Press Enter or click the remote to turn on the TV and change channels."
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onPressStart()
        }
      }}
    />
  )
}
