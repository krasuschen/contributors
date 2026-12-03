import * as T from 'three'
import { makeFigure } from './figurine.js'
import { loadParts } from './meshy.js'
import { lightScene } from './plaza.js'

export async function renderModels(looks, base, signal, copy) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  try {
    renderer.setSize(288, 356, false)
    renderer.setClearColor(0, 0)
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.06
    // makeFigure also builds any part whose GLB did not load.
    await loadParts(base, looks.map(({ figure }) => figure))
    signal?.throwIfAborted()
    const scene = new T.Scene()
    lightScene(scene)
    const group = new T.Group()
    scene.add(group)
    const half = 2.15, side = half * 288 / 356
    const camera = new T.OrthographicCamera(-side, side, half, -half, 0.1, 20)
    camera.position.set(0, 2.51, 8)
    camera.lookAt(0, 1.97, 0)
    const surface = document.createElement('canvas')
    surface.width = 288
    surface.height = 356
    const source = surface.getContext('2d', { willReadFrequently: true })
    for (const [index, { figure, rotation }] of looks.entries()) {
      signal?.throwIfAborted()
      group.clear()
      group.rotation.y = rotation
      group.add(makeFigure(figure))
      renderer.render(scene, camera)
      source.clearRect(0, 0, 288, 356)
      source.drawImage(renderer.domElement, 0, 0)
      copy(source, index)
      if (index % 4 === 3) await new Promise(resolve => setTimeout(resolve, 0))
    }
  } finally {
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
