import * as T from 'three'
import { makeFigure, makeVinylMaterial } from './figurine.js'

const plazaCapacity = 126
const shadowSize = 32
const shadowPixels = new Uint8Array(shadowSize * shadowSize * 4)
for (let i = 0; i < shadowSize * shadowSize; i++) {
  const x = (i % shadowSize + 0.5) / shadowSize * 2 - 1
  const y = (Math.floor(i / shadowSize) + 0.5) / shadowSize * 2 - 1
  const opacity = Math.round(255 * Math.max(0, 1 - x * x - y * y) ** 1.7)
  shadowPixels.set([opacity, opacity, opacity, 255], i * 4)
}
const shadowTexture = new T.DataTexture(shadowPixels, shadowSize, shadowSize)
shadowTexture.magFilter = T.LinearFilter
shadowTexture.minFilter = T.LinearFilter
shadowTexture.needsUpdate = true

export function visiblePlazaEntries(entries, focusedLogin) {
  const visible = entries.slice(0, plazaCapacity)
  const focused = entries.find(entry => entry.login === focusedLogin)
  if (focused) {
    const index = visible.indexOf(focused)
    if (index > 0) [visible[0], visible[index]] = [focused, visible[0]]
    if (index === -1) {
      visible.pop()
      visible.unshift(focused)
    }
  }
  return visible
}

export function contactShadow(color, opacity) {
  return new T.MeshBasicMaterial({ color, opacity, alphaMap: shadowTexture, transparent: true, depthWrite: false })
}

function seeded(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function crowdSlots(count, columns) {
  const rows = Math.ceil(count / columns)
  const random = seeded(30917)
  return Array.from({ length: rows }, (_, row) => {
    const length = Math.floor(count / rows) + Number(row < count % rows)
    return Array.from({ length }, (_, column) => {
      const offset = column - (length - 1) / 2
      return {
        offset,
        x: offset * 2.62 + (row % 2 ? 0.32 : 0),
        z: -row * 6.4,
        scale: 0.94 + random() * 0.12,
        rotation: (random() - 0.5) * 0.46
      }
    }).sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset))
  }).flat()
}

export function lightScene(scene, lower = 0xb0b6ee) {
  scene.add(new T.HemisphereLight(0xfff5eb, lower, 1.82))
  const key = new T.DirectionalLight(0xffefe4, 2.5)
  key.position.set(-3.5, 6, 5)
  const fill = new T.DirectionalLight(0xdce7ff, 0.84)
  fill.position.set(4, 2, 5)
  const rim = new T.DirectionalLight(0xb6cdff, 1.6)
  rim.position.set(3, 4.5, -5)
  scene.add(key, fill, rim)
}

export function mountRenderer(node, scene, camera, onSize) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  renderer.domElement.setAttribute('aria-hidden', 'true')
  node.prepend(renderer.domElement)
  const render = () => renderer.render(scene, camera)
  function resize() {
    if (!node.clientWidth || !node.clientHeight) return
    renderer.setSize(node.clientWidth, node.clientHeight, false)
    onSize(node.clientWidth, node.clientHeight)
    render()
  }
  new ResizeObserver(resize).observe(node)
  resize()
  return { renderer, render }
}

function batch(figures) {
  const pool = new Map()
  for (const figure of figures) {
    figure.updateMatrixWorld(true)
    figure.traverse(child => {
      if (!child.isMesh) return
      if (!pool.has(child.geometry)) pool.set(child.geometry, [])
      pool.get(child.geometry).push(child)
    })
  }
  const group = new T.Group()
  const material = makeVinylMaterial(0xffffff)
  for (const [geo, children] of pool) {
    const instanced = new T.InstancedMesh(geo, material, children.length)
    children.forEach((child, index) => {
      instanced.setMatrixAt(index, child.matrixWorld)
      instanced.setColorAt(index, child.material.color)
    })
    group.add(instanced)
  }
  return group
}

export function framePlazaCamera(camera, bounds, width, height, bottomInset = 0) {
  const aspect = width / height
  const topPadding = height * 0.15
  const bottomPadding = Math.max(topPadding, bottomInset)
  const verticalFraction = 1 - (topPadding + bottomPadding) / height
  const halfHeight = Math.max((bounds.max.y - bounds.min.y) / (2 * verticalFraction), (bounds.max.x - bounds.min.x) / (1.78 * aspect))
  const x = (bounds.max.x + bounds.min.x) / 2
  const y = (bounds.max.y + bounds.min.y) / 2 + halfHeight * (topPadding - bottomPadding) / height
  camera.left = x - halfHeight * aspect
  camera.right = x + halfHeight * aspect
  camera.top = y + halfHeight
  camera.bottom = y - halfHeight
  camera.updateProjectionMatrix()
}

export function createPlaza(node) {
  const scene = new T.Scene()
  scene.fog = new T.Fog(0x4652d2, 18, 56)
  lightScene(scene, 0x8193ee)
  const camera = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 500)
  camera.position.set(0.8, 8.6, 12)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const shadowGeo = new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
  const shadow = new T.InstancedMesh(shadowGeo, contactShadow(0x1a1b79, 0.51), plazaCapacity)
  shadow.count = 0
  const matrix = new T.Matrix4()
  const crowd = new T.Group()
  const spotlight = new T.Mesh(
    new T.RingGeometry(0.69, 0.87, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xcbd4ff, side: T.DoubleSide })
  )
  spotlight.scale.set(1.12, 1, 0.81)
  spotlight.visible = false
  scene.add(crowd, shadow, spotlight)
  const featuredLabel = node.querySelector('.featured-label')
  const bounds = new T.Box3()
  const box = new T.Box3()
  const corner = new T.Vector3()
  let visible = []
  let focused
  let columns

  function place(nextColumns) {
    const previous = crowd.children[0]
    if (previous) {
      previous.children.forEach(mesh => mesh.dispose())
      previous.children[0]?.material.dispose()
      crowd.remove(previous)
    }
    spotlight.visible = false
    bounds.makeEmpty()
    const placements = crowdSlots(visible.length, nextColumns)
    const figures = visible.map((entry, index) => {
      const { x, z, scale, rotation } = placements[index]
      const selected = entry === focused
      const model = makeFigure(entry.figure)
      model.position.set(x, 0.02, z)
      model.rotation.y = selected ? 0.10 : rotation
      model.scale.setScalar(scale * (selected && visible.length > 1 ? 1.18 : 1))
      box.setFromObject(model)
      for (const a of [box.min.x, box.max.x]) for (const b of [box.min.y, box.max.y]) for (const c of [box.min.z, box.max.z]) {
        bounds.expandByPoint(corner.set(a, b, c).applyMatrix4(camera.matrixWorldInverse))
      }
      matrix.makeScale(1.16 * scale, 1, 0.84 * scale)
      matrix.setPosition(x, 0.011, z)
      shadow.setMatrixAt(index, matrix)
      if (selected) {
        spotlight.position.set(x, 0.015, z)
        spotlight.visible = true
      }
      return model
    })
    shadow.count = figures.length
    shadow.instanceMatrix.needsUpdate = true
    shadow.computeBoundingSphere()
    if (figures.length) crowd.add(batch(figures))
    columns = nextColumns
  }

  function frame(width, height) {
    const count = visible.length
    const aspect = width / height
    const nextColumns = count <= 3 ? Math.max(1, count)
      : Math.min(Math.ceil(count / 2), Math.max(2, Math.round(Math.sqrt(count * aspect * 1.45))))
    if (columns !== nextColumns) place(nextColumns)
    if (bounds.isEmpty()) return
    const bottomInset = featuredLabel?.offsetHeight ? height - featuredLabel.offsetTop + 8 : 0
    framePlazaCamera(camera, bounds, width, height, bottomInset)
    scene.fog.near = -bounds.min.z * 0.76
    scene.fog.far = -bounds.min.z * 2.35
  }

  const { render } = mountRenderer(node, scene, camera, frame)
  return function updateFeatured(entries, focusedLogin) {
    focused = entries.find(entry => entry.login === focusedLogin)
    visible = visiblePlazaEntries(entries, focusedLogin)
    columns = undefined
    if (node.clientWidth && node.clientHeight) frame(node.clientWidth, node.clientHeight)
    render()
  }
}
