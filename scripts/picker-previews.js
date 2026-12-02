import * as T from 'three'
import { counts, initial, makeFigure, parts } from '../src/figurine.js'
import { loadParts } from '../src/meshy.js'
import { lightScene } from '../src/plaza.js'
import { saveFile } from '../src/share.js'

const tileSize = 120
const columns = Math.max(...Object.values(counts))
const modeledStyles = Object.values(counts).reduce((sum, count) => sum + count, -1)
const front = [0.15, 0.18, 1]
const views = {
  hair: [0, 2.94, 0.16, 0.98, [0.22, 0.28, 1]],
  eyes: [0, 2.56, 0.39, 0.56, front],
  nose: [0, 2.43, 0.48, 0.34, [0.43, 0.13, 1]],
  mouth: [0, 2.27, 0.45, 0.36, front],
  ears: [0.57, 2.53, 0.09, 0.52, [1, 0.05, 0.55]],
  body: [0, 1.37, 0.05, 0.84, front],
  arms: [0, 1.3, 0.03, 1.01, [0.12, 0.12, 1]],
  shoes: [0, 0.33, 0.16, 0.66, [0.24, 0.35, 1]]
}
const accessories = [
  [0, 2.58, 0.12, 0.89, front],
  [0, 2.55, 0.4, 0.69, front],
  [0, 2.97, 0.24, 0.92, front],
  [0.48, 3.0, 0.24, 0.5, [0.58, 0.22, 1]],
  [0, 2.73, 0, 0.99, [0.34, 0.16, 1]],
  [0.11, 1.23, 0.29, 0.56, front],
  [0.37, 3.03, 0.47, 0.45, front]
]
const longHairView = [0, 2.48, 0.08, 1.13, [0.28, 0.23, 1]]

const button = document.querySelector('#render')
const status = document.querySelector('#status')

async function makeSheet() {
  const loaded = await loadParts(import.meta.env.BASE_URL)
  if (loaded !== modeledStyles) throw new Error(`Expected ${modeledStyles} Meshy parts, loaded ${loaded}.`)
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setSize(tileSize, tileSize, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  const scene = new T.Scene()
  lightScene(scene)
  const figure = new T.Group()
  scene.add(figure)
  const sheet = document.createElement('canvas')
  sheet.width = columns * tileSize
  sheet.height = parts.length * tileSize
  const context = sheet.getContext('2d')

  try {
    for (const [row, part] of parts.entries()) {
      for (let index = 0; index < counts[part]; index++) {
        const option = { ...initial, hair: 1, [part]: index }
        const view = part === 'hair' && index === 6 ? longHairView : views[part]
        const [x, y, z, size, angle] = part === 'extras' ? accessories[index] : view
        const camera = new T.OrthographicCamera(-size, size, size, -size, 0.1, 30)
        const center = new T.Vector3(x, y, z)
        camera.position.fromArray(angle).normalize().multiplyScalar(8).add(center)
        camera.lookAt(center)
        figure.clear()
        figure.add(makeFigure(option))
        renderer.render(scene, camera)
        context.drawImage(renderer.domElement, index * tileSize, row * tileSize)
      }
    }
    return await new Promise((resolve, reject) => sheet.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('Could not create the preview sheet.')),
      'image/webp', 0.88
    ))
  } finally {
    renderer.dispose()
  }
}

button.addEventListener('click', async () => {
  button.disabled = true
  status.textContent = 'Rendering the styles…'
  try {
    saveFile(await makeSheet(), 'part-previews.webp')
    status.textContent = 'Preview sheet downloaded.'
  } catch (error) {
    status.textContent = error.message
  } finally {
    button.disabled = false
  }
})
