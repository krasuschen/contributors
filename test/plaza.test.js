import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, OrthographicCamera, Vector3 } from 'three'
import { framePlazaCamera } from '../src/plaza.js'

function plazaCamera() {
  const camera = new OrthographicCamera(-3, 3, 3, -3, 0.1, 500)
  camera.position.set(0.8, 8.6, 12)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  return camera
}

function assertFiguresInFrame(camera, bounds, width, height, bottomInset = 0) {
  const viewBounds = new Box3()
  for (const box of bounds) viewBounds.union(box.clone().applyMatrix4(camera.matrixWorldInverse))
  framePlazaCamera(camera, viewBounds, width, height, bottomInset)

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

test('the plaza frames every figure in staggered rows when the panel is resized', () => {
  const camera = plazaCamera()
  const bounds = Array.from({ length: 10 }, (_, i) => {
    const row = Math.floor(i / 4)
    const x = (i % 4 - 1.5) * 2.62 + (row % 2 ? 0.32 : 0)
    const z = -row * 6.4
    const scale = i === 9 ? 1.18 : 1
    return new Box3(new Vector3(x - scale, 0, z - scale), new Vector3(x + scale, 3.6 * scale, z + scale))
  })

  assertFiguresInFrame(camera, bounds, 680, 558)
  assertFiguresInFrame(camera, bounds, 350, 428)
  assertFiguresInFrame(camera, bounds, 340, 310)
  assertFiguresInFrame(camera, bounds, 340, 310, 120)
  assertFiguresInFrame(camera, bounds, 720, 470)
})

test('the plaza refits as the crowd changes between one figure and full capacity', () => {
  const camera = plazaCamera()
  const single = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 3.6, 1))
  const crowd = Array.from({ length: 126 }, (_, i) => {
    const row = Math.floor(i / 14)
    const x = (i % 14 - 6.5) * 2.62 + (row % 2 ? 0.32 : 0)
    const z = -row * 6.4
    return single.clone().translate(new Vector3(x, 0, z))
  })

  assertFiguresInFrame(camera, [single], 350, 428)
  assertFiguresInFrame(camera, crowd, 350, 428)
  assertFiguresInFrame(camera, [single], 350, 428)
})
