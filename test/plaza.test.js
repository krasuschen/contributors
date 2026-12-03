import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, PerspectiveCamera, Vector3 } from 'three'
import { framePlazaCamera } from '../src/plaza.js'

function assertFiguresInFrame(camera, bounds, width, height, bottomInset = 0) {
  framePlazaCamera(camera, bounds, width, height, bottomInset)
  camera.updateMatrixWorld()

  bounds.forEach(({ min, max }, index) => {
    for (const x of [min.x, max.x]) {
      for (const y of [min.y, max.y]) {
        for (const z of [min.z, max.z]) {
          const point = new Vector3(x, y, z).project(camera)
          const context = `figure ${index + 1} at ${width}×${height}`
          const screenY = (1 - point.y) * height / 2
          assert.ok(Math.abs(point.x) < 0.95, `horizontal framing for ${context}`)
          assert.ok(screenY >= height * 0.14, `top padding for ${context}`)
          assert.ok(screenY <= height - Math.max(height * 0.14, bottomInset), `bottom padding for ${context}`)
          assert.ok(point.z >= -1 && point.z <= 1, `clipping planes for ${context}`)
        }
      }
    }
  })
}

test('the plaza frames every figure in a wide row when the panel is resized', () => {
  const camera = new PerspectiveCamera(41, 1, 0.1, 100)
  const bounds = Array.from({ length: 10 }, (_, i) => {
    const x = (i - 4.5) * 2.34
    const scale = i === 9 ? 1.26 : 1
    return new Box3(new Vector3(x - scale, 0, 7 - scale), new Vector3(x + scale, 3.6 * scale, 7 + scale))
  })

  assertFiguresInFrame(camera, bounds, 680, 558)
  assertFiguresInFrame(camera, bounds, 350, 428)
  assertFiguresInFrame(camera, bounds, 340, 310)
  assertFiguresInFrame(camera, bounds, 340, 310, 120)
  assertFiguresInFrame(camera, bounds, 720, 470)
})

test('the plaza refits as the crowd changes between one figure and full capacity', () => {
  const camera = new PerspectiveCamera(41, 1, 0.1, 100)
  const single = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 3.6, 1))
  const crowd = Array.from({ length: 126 }, (_, i) => {
    const row = Math.floor(i / 14)
    const x = (i % 14 - 6.5) * 2.34 + (row % 2 ? 1.12 : 0)
    const z = 7 - row * 2.7
    return single.clone().translate(new Vector3(x, 0, z))
  })

  assertFiguresInFrame(camera, [single], 350, 428)
  assertFiguresInFrame(camera, crowd, 350, 428)
  assertFiguresInFrame(camera, [single], 350, 428)
})
