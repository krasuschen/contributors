import * as T from 'three'
import { makeFigure, randomFigure } from './figurine.js'
import { plazaCapacity, seeded } from './roster.js'

export function contributorFigure(login) {
  let hash = 2166136261
  for (const character of login.toLowerCase()) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  return randomFigure(seeded(hash), { independentColors: false })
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
  const random = seeded(30917)
  const shadowGeo = new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
  const shadow = new T.InstancedMesh(shadowGeo, new T.MeshBasicMaterial({ color: 0x172184, transparent: true, opacity: 0.28, depthWrite: false }), plazaCapacity)
  shadow.count = 0
  const matrix = new T.Matrix4()
  const slots = Array.from({ length: plazaCapacity }, (_, i) => {
    const row = Math.floor(i / 14)
    const column = i % 14
    const x = (column - 6.5) * 2.34 + (row % 2 ? 1.12 : 0) + (random() - 0.5) * 0.52
    const z = 7.0 - row * 2.70 + (random() - 0.5) * 0.7
    return { row, column, x, z, scale: 0.83 + random() * 0.26, rotation: (random() - 0.43) * 0.84 }
  }).sort((a, b) => a.row - b.row || Math.abs(a.column - 6.5) - Math.abs(b.column - 6.5))
  const crowd = new T.Group()
  const spotlight = new T.Mesh(
    new T.RingGeometry(0.69, 0.87, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xcbd4ff, side: T.DoubleSide })
  )
  spotlight.scale.set(1.12, 1, 0.81)
  spotlight.visible = false
  scene.add(crowd, shadow, spotlight)
  const { render } = mountRenderer(node, scene, camera, (width, height) => {
    camera.aspect = width / height
    camera.fov = width < 480 ? 45 : 39
    camera.position.set(5.3, 8.2, width < 480 ? 17.7 : 17.0)
    camera.lookAt(0.15, 1.3, -3.7)
    camera.updateProjectionMatrix()
  })
  return function updateFeatured(entries, focusedLogin) {
    const previous = crowd.children[0]
    if (previous) {
      previous.children.forEach(mesh => mesh.dispose())
      previous.children[0]?.material.dispose()
      crowd.remove(previous)
    }
    spotlight.visible = false
    const focused = entries.find(entry => entry.login === focusedLogin)
    const visible = entries.slice(0, plazaCapacity)
    if (focused) {
      const index = visible.indexOf(focused)
      if (index > 0) [visible[0], visible[index]] = [focused, visible[0]]
    }
    const figures = visible.map((entry, index) => {
      const { x, z, scale, rotation } = slots[index]
      const selected = entry === focused
      const model = makeFigure(entry.figure, { primitiveOnly: entry.generated && !selected })
      model.position.set(x, 0.02, z)
      model.rotation.y = selected ? 0.10 : rotation
      model.scale.setScalar(scale * (selected ? 1.26 : 1))
      matrix.makeScale(0.83 * scale, 1, 0.58 * scale)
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
    render()
  }
}
