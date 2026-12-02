import * as T from 'three'
import { makeFigure, randomFigure } from './figurine.js'

export const guestCount = 126

function seeded(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

export function lightScene(scene, lower = 0x96a3e8) {
  scene.add(new T.HemisphereLight(0xfff6eb, lower, 2.25))
  const key = new T.DirectionalLight(0xfff5ee, 2.2)
  key.position.set(-4, 7, 4)
  scene.add(key)
  const edge = new T.DirectionalLight(0xa9c4ff, 1.05)
  edge.position.set(4, 4, -4)
  scene.add(edge)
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
  const material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 })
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

export function createPlaza(node) {
  const scene = new T.Scene()
  scene.fog = new T.Fog(0x535ae1, 18, 56)
  lightScene(scene, 0x7983f1)
  const camera = new T.PerspectiveCamera(41, 1, 0.1, 100)
  const dots = new T.Group()
  const guests = []
  const random = seeded(30917)
  const shadowGeo = new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
  const shadow = new T.InstancedMesh(shadowGeo, new T.MeshBasicMaterial({ color: 0x172184, transparent: true, opacity: 0.28, depthWrite: false }), guestCount)
  const matrix = new T.Matrix4()
  for (let i = 0; i < guestCount; i++) {
    const row = Math.floor(i / 14)
    const column = i % 14
    const model = makeFigure(randomFigure(random, { independentColors: false }), { primitiveOnly: true })
    const x = (column - 6.5) * 2.34 + (row % 2 ? 1.12 : 0) + (random() - 0.5) * 0.52
    const z = 7.0 - row * 2.70 + (random() - 0.5) * 0.7
    const scale = 0.83 + random() * 0.26
    model.position.set(x, 0.02, z)
    model.rotation.y = (random() - 0.43) * 0.84
    model.scale.setScalar(scale)
    guests.push(model)
    matrix.makeScale(0.83 * scale, 1, 0.58 * scale)
    matrix.setPosition(x, 0.011, z)
    shadow.setMatrixAt(i, matrix)
  }
  dots.add(shadow, batch(guests))
  scene.add(dots)
  const featured = new T.Group()
  const spotlight = new T.Mesh(
    new T.RingGeometry(0.69, 0.87, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xcbd4ff, side: T.DoubleSide })
  )
  spotlight.scale.set(1.12, 1, 0.81)
  spotlight.visible = false
  scene.add(featured, spotlight)
  const slotOrder = Array.from({ length: guestCount }, (_, i) => i).sort((a, b) => {
    const row = Math.floor(a / 14) - Math.floor(b / 14)
    return row || Math.abs(a % 14 - 6.5) - Math.abs(b % 14 - 6.5)
  })
  const { render } = mountRenderer(node, scene, camera, (width, height) => {
    camera.aspect = width / height
    camera.fov = width < 480 ? 45 : 39
    camera.position.set(5.3, 8.2, width < 480 ? 17.7 : 17.0)
    camera.lookAt(0.15, 1.3, -3.7)
    camera.updateProjectionMatrix()
  })
  return function updateFeatured(entries, focusedLogin) {
    const previous = featured.children[0]
    if (previous) {
      previous.children.forEach(mesh => mesh.dispose())
      previous.children[0]?.material.dispose()
      featured.remove(previous)
    }
    spotlight.visible = false
    const focused = entries.find(entry => entry.login === focusedLogin)
    const ordered = focused ? [focused, ...entries.filter(entry => entry !== focused)] : entries
    const visible = ordered.slice(0, guestCount)
    if (!visible.length) {
      dots.children[1].visible = true
      render()
      return
    }
    const substituted = guests.slice()
    visible.forEach((entry, index) => {
      const slot = slotOrder[index]
      const replacement = makeFigure(entry.figure)
      replacement.position.copy(guests[slot].position)
      replacement.rotation.copy(guests[slot].rotation)
      replacement.scale.copy(guests[slot].scale).multiplyScalar(1.055)
      if (entry === focused) {
        replacement.rotation.y = 0.10
        replacement.scale.multiplyScalar(1.20)
        const { x, z } = replacement.position
        spotlight.position.set(x, 0.015, z)
        spotlight.visible = true
      }
      substituted[slot] = replacement
    })
    featured.add(batch(substituted))
    dots.children[1].visible = false
    render()
  }
}
