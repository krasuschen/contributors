import * as T from 'three'
import { partColor, pupil, rubber } from './figure-colors.js'

export { counts, fields, initial, legacyFields, normalizeFigure, overrideColorFields, palettes, parts, randomFigure } from './selection.js'
export { partColor } from './figure-colors.js'

export const pairedParts = new Set(['eyes', 'ears', 'arms', 'shoes'])
const sphere = new T.SphereGeometry(1, 20, 14)
const longHairLocks = [-1, 1].map(side => {
  const geometry = new T.SphereGeometry(1, 20, 24)
  const vertices = geometry.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const drop = (1 - vertices.getY(i)) / 2
    const sweep = 0.31 + 0.49 * Math.sin(drop * 2.03) + 0.09 * Math.sin(drop * 7.7)
    const depth = 0.19 + 0.26 * Math.sin(drop * 2.42)
    vertices.setXYZ(i, side * sweep + vertices.getX(i) * 0.225, 3.38 - drop * 1.95, depth + vertices.getZ(i) * 0.21)
  }
  geometry.computeVertexNormals()
  return geometry
})
const loop = new T.TorusGeometry(1, 0.16, 10, 24)
const button = new T.CylinderGeometry(1, 1, 1, 24)
const faceY = 2.57
const faceRadii = [0.76, 0.72, 0.62]
const sides = [-1, 1]
const cheeks = sides.map(side => {
  const geometry = new T.CircleGeometry(1, 28)
  const vertices = geometry.attributes.position
  const [width, height, depth] = faceRadii
  for (let i = 0; i < vertices.count; i++) {
    const x = side * 0.425 + vertices.getX(i) * 0.105
    const y = faceY - 0.196 + vertices.getY(i) * 0.046 + side * vertices.getX(i) * 0.012
    const z = depth * Math.sqrt(1 - (x / width) ** 2 - ((y - faceY) / height) ** 2)
    vertices.setXYZ(i, x, y, z + 0.007)
  }
  geometry.computeVertexNormals()
  return geometry
})
const skinWhite = '#fff4ed'
const shoeSizes = [[0.218, 0.205, 0.328], [0.215, 0.243, 0.34], [0.22, 0.155, 0.34], [0.212, 0.166, 0.326], [0.232, 0.142, 0.35], [0.23, 0.245, 0.342]]
const shoeFloor = 0.052

const materials = new Map()
const assets = new Map()
const catchlights = new WeakMap()
const eyeRay = new T.Raycaster(new T.Vector3(-0.22, 0.27, 2), new T.Vector3(0, 0, -1))

function eyeCatchlight(geometry) {
  if (!catchlights.has(geometry)) {
    catchlights.set(geometry, eyeRay.intersectObject(new T.Mesh(geometry))[0]?.point ?? null)
  }
  return catchlights.get(geometry)
}

export function setPartAsset(part, index, geometry, mirrored) {
  const bands = part === 'body' && index === 3 ? shirtBands(geometry) : []
  assets.set(`${part}:${index}`, { geometry, mirrored, bands })
}

function shirtBands(geometry) {
  const torso = new T.Mesh(geometry)
  const probe = new T.Raycaster()
  const forward = new T.Vector3(0, 0, -1)
  return [-0.31, -0.04, 0.23].flatMap(y => {
    const points = [-0.48, -0.32, -0.16, 0, 0.16, 0.32, 0.48].map(x => {
      probe.set(new T.Vector3(x, y, 2), forward)
      return probe.intersectObject(torso)[0]?.point
    })
    if (points.some(point => !point)) return []
    for (const point of points.slice(1, -1)) point.z += 0.05
    points[0].z -= 0.14
    points.at(-1).z -= 0.14
    return new T.TubeGeometry(new T.CatmullRomCurve3(points), 24, 0.106, 8)
  })
}

export function makeVinylMaterial(color) {
  return new T.MeshStandardMaterial({ color, roughness: 0.53 })
}

function material(color) {
  if (!materials.has(color)) materials.set(color, makeVinylMaterial(color))
  return materials.get(color)
}

export const figurePoses = ['stand', 'base', 'stack', 'wing-left', 'wing-right', 'cheer']

function poseArm(pose, side) {
  switch (pose) {
    case 'base': return { angle: 2.36, z: 0.05, legSpread: 0.055 }
    case 'stack': return { angle: 1.46, z: 0.02, legSpread: 0.02 }
    case 'wing-left': return side < 0 ? { angle: 2.58, z: 0.05, legSpread: 0.03 } : { angle: 0.62, z: 0.08, legSpread: 0.03 }
    case 'wing-right': return side > 0 ? { angle: 2.58, z: 0.05, legSpread: 0.03 } : { angle: 0.62, z: 0.08, legSpread: 0.03 }
    case 'cheer': return { angle: 2.66, z: 0.06, legSpread: 0.015 }
    default: return null
  }
}

export function makeFigure(fig, { primitiveOnly = false, painted = true, pose = 'stand', headPitch = 0, articulated = false } = {}) {
  const figure = new T.Group()
  let limb = null
  let currentParent = figure
  let headContainer = figure
  if (headPitch) {
    const headPivot = new T.Group()
    headPivot.position.set(0, 2.08, 0)
    headPivot.rotation.x = headPitch
    headContainer = new T.Group()
    headContainer.position.set(0, -2.08, 0)
    headPivot.add(headContainer)
    figure.add(headPivot)
  }
  const skin = partColor(fig, 'skin')
  const dye = partColor(fig, 'hair')
  const outfit = partColor(fig, 'body')
  const eyes = partColor(fig, 'eyes')
  const ears = partColor(fig, 'ears')
  const arms = partColor(fig, 'arms')
  const shoeColor = partColor(fig, 'shoes')
  const [sx, sy, sz] = shoeSizes[fig.shoes]
  const legBottom = Math.max(0.37, shoeFloor + sy * 2 - 0.045)
  const legHeight = (1.17 - legBottom) / 2
  const dark = new T.Color(outfit).multiplyScalar(0.44).getStyle()
  function mesh(geometry, color, position, scale, turn = [0, 0, 0]) {
    const part = new T.Mesh(geometry, material(color))
    part.position.set(...position)
    part.scale.set(...scale)
    part.rotation.set(...turn)
    if (articulated && limb) part.userData.limb = limb
    currentParent.add(part)
    return part
  }
  function blob(color, x, y, z, a, b, c, tilt = 0) {
    return mesh(sphere, color, [x, y, z], [a, b, c], [0, 0, tilt])
  }
  function ring(color, x, y, z, a, b, c, tilt = 0) {
    return mesh(loop, color, [x, y, z], [a, b, c], [0, 0, tilt])
  }
  function external(part, color, position, scale, turn, side = 1) {
    const asset = primitiveOnly ? null : assets.get(`${part}:${fig[part]}`)
    if (!asset) return false
    return mesh(side < 0 ? asset.mirrored : asset.geometry, color, position, scale, turn)
  }
  limb = 'head'
  currentParent = headContainer
  blob(skin, 0, faceY, 0, ...faceRadii)
  if (painted) {
    const blush = new T.Color(skin).lerp(new T.Color('#e87a91'), 0.42).getStyle()
    for (const cheek of cheeks) mesh(cheek, blush, [0, 0, 0], [1, 1, 1])
  }
  limb = null
  currentParent = figure
  blob(skin, 0, 1.93, 0, 0.27, 0.35, 0.26)
  const bodySizes = [[0.56, 0.58, 0.43], [0.55, 0.68, 0.41], [0.61, 0.59, 0.45], [0.47, 0.65, 0.41], [0.65, 0.58, 0.43], [0.60, 0.64, 0.44], [0.60, 0.61, 0.43]]
  const bodySize = bodySizes[fig.body]
  const bodyCenter = [0, 1.36, 0]
  if (external('body', outfit, bodyCenter, bodySize)) {
    const [width, , depth] = bodySize
    blob(outfit, 0, 1.36, 0, width * 0.72, 0.52, depth * 0.60)
    if (fig.body === 3) {
      const stripeColor = new T.Color(outfit).lerp(new T.Color(rubber), 0.26).getStyle()
      for (const band of assets.get('body:3').bands) mesh(band, stripeColor, bodyCenter, bodySize)
    }
  } else {
    blob(outfit, 0, 1.36, 0, ...bodySize)
    switch (fig.body) {
      case 1:
        blob(dark, 0, 1.81, -0.09, 0.41, 0.22, 0.35)
        blob(rubber, 0.19, 1.56, 0.367, 0.037, 0.13, 0.034, -0.12)
        blob(rubber, -0.19, 1.56, 0.367, 0.037, 0.13, 0.034, 0.12)
        break
      case 2:
        blob(dark, 0, 1.13, 0.04, 0.58, 0.12, 0.43)
        blob(rubber, 0, 1.46, 0.426, 0.055, 0.22, 0.035)
        break
      case 3:
        for (const y of [1.2, 1.41, 1.62]) blob(rubber, 0, y, 0.065, 0.47, 0.068, 0.366)
        break
      case 4:
        for (const x of [-0.28, 0.28]) blob(dark, x, 1.55, 0.37, 0.087, 0.29, 0.085)
        blob(dark, 0, 1.29, 0.35, 0.43, 0.32, 0.12)
        break
      case 5:
        blob(rubber, 0, 1.89, 0.02, 0.33, 0.135, 0.27)
        blob(dark, 0, 1.44, 0.42, 0.235, 0.158, 0.05)
        for (const x of [-0.102, 0, 0.102]) blob(rubber, x, 1.45, 0.466, 0.032, 0.032, 0.023)
        break
      case 6:
        blob(dark, 0, 1.805, -0.015, 0.335, 0.105, 0.28)
        blob(rubber, 0, 1.44, 0.381, 0.037, 0.32, 0.067)
        for (const side of sides) {
          blob(dark, side * 0.227, 1.26, 0.362, 0.159, 0.116, 0.093)
          blob(outfit, side * 0.227, 1.309, 0.424, 0.129, 0.045, 0.041)
        }
        break
      default:
        blob(rubber, 0.24, 1.63, 0.35, 0.11, 0.085, 0.048, 0.15)
    }
  }

  const eyeSizes = [[0.095, 0.128, 0.085], [0.119, 0.137, 0.09], [0.119, 0.054, 0.08], [0.115, 0.06, 0.081], [0.11, 0.148, 0.087], [0.141, 0.141, 0.083]]
  for (const s of sides) {
    currentParent = figure
    const custom = poseArm(pose, s)
    const spread = custom?.legSpread || 0
    limb = s < 0 ? 'leftLeg' : 'rightLeg'
    blob(dark, s * (0.246 + spread * 0.5), legBottom + legHeight, 0, 0.243, legHeight, 0.255, s * (0.06 + spread * 1.4))
    blob(dark, s * (0.271 + spread), 0.45, -0.028, 0.115, 0.27, 0.13)
    limb = s < 0 ? 'leftArm' : 'rightArm'
    if (custom) {
      const { angle, z: az } = custom
      const sin = Math.sin(angle)
      const cos = Math.cos(angle)
      const shoulderX = 0.45
      const shoulderY = 1.56
      const ax = shoulderX + sin * 0.22
      const ay = shoulderY - cos * 0.22
      const handX = shoulderX + sin * 0.52
      const handY = shoulderY - cos * 0.52
      blob(arms, s * (shoulderX + ax) / 2, (shoulderY + ay) / 2, az * 0.5, 0.175, 0.165, 0.165, s * angle * 0.35)
      const fittedArm = external('arms', arms, [s * ax, ay - 0.03, az], [0.21, 0.35, 0.23], [0, 0, s * angle], s)
      blob(arms, s * ax, ay, az, ...(fittedArm ? [0.166, 0.305, 0.175] : [0.22, 0.39, 0.24]), s * angle)
      blob(skin, s * handX, handY, az + 0.012, 0.145, 0.17, 0.147, s * angle)
    } else {
      const armPoses = [[0.57, 1.36, 0.00, 0.27], [0.67, 1.50, 0.04, 0.58], [0.56, 1.39, 0.19, -0.22], [0.59, 1.46, 0.07, 0.35], [0.60, 1.41, -0.10, 0.48]]
      const [ax, ay, az, angle] = armPoses[fig.arms]
      const handX = ax + Math.sin(angle) * 0.28
      blob(arms, s * (ax + 0.26) / 2, ay + 0.12, az * 0.60, (ax - 0.26) / 2 + 0.12, 0.153, 0.158, s * angle * 0.18)
      const fittedArm = external('arms', arms, [s * ax, ay + 0.067, az], [0.21, 0.35, 0.23], [0, 0, s * angle], s)
      blob(arms, s * ax, ay + 0.10, az, ...(fittedArm ? [0.166, 0.305, 0.175] : [0.22, 0.39, 0.24]), s * angle)
      blob(skin, s * handX, ay - (fig.arms === 4 && fittedArm ? 0.30 : 0.25), az + 0.012, 0.145, 0.17, 0.147, s * angle)
    }
    limb = s < 0 ? 'leftLeg' : 'rightLeg'
    const foot = [s * (0.282 + spread), shoeFloor + sy, 0.12]
    if (!external('shoes', shoeColor, foot, [sx, sy, sz], [0, s * 0.095, 0], s)) {
      blob(shoeColor, ...foot, sx, sy, sz)
      blob(fig.shoes === 0 ? '#c3bdf4' : rubber, foot[0], shoeFloor + 0.053, 0.14, sx, 0.053, sz * 0.93)
      if (fig.shoes === 2 || fig.shoes === 4) blob(dark, s * 0.27, 0.30, 0.3, 0.2, 0.055, 0.11)
      if (fig.shoes === 5) blob(dark, s * 0.27, 0.42, 0.07, 0.254, 0.058, 0.26)
    }

    limb = 'head'
    currentParent = headContainer
    const earSizes = [[0.16, 0.23, 0.15], [0.20, 0.17, 0.16], [0.14, 0.28, 0.15], [0.20, 0.22, 0.15], [0.14, 0.17, 0.14], [0.24, 0.24, 0.15]]
    if (!external('ears', ears, [s * 0.69, 2.52, 0.012], earSizes[fig.ears], [0, 0, s * -0.13], s)) {
      blob(ears, s * 0.69, 2.52, 0.012, ...earSizes[fig.ears], s * -0.18)
      if (fig.ears === 4) blob('#ffca62', s * 0.745, 2.39, 0.095, 0.064, 0.086, 0.055)
      if (fig.ears === 5) blob(ears, s * 0.835, 2.64, 0.012, 0.087, 0.18, 0.09, s * -0.75)
    }

    const eye = external('eyes', eyes, [s * 0.269, fig.eyes === 4 ? 2.588 : 2.54, 0.557], eyeSizes[fig.eyes], undefined, s)
    if (eye) {
      if (painted && [0, 1, 4].includes(fig.eyes)) {
        const point = eyeCatchlight(eye.geometry)
        if (point) {
          eye.updateMatrix()
          const glint = point.clone().applyMatrix4(eye.matrix)
          blob(skinWhite, glint.x, glint.y, glint.z + 0.006, 0.019, 0.024, 0.010, -0.22)
        }
      }
      continue
    }
    if (fig.eyes === 3) {
      for (let n = 0; n < 3; n++) blob(eyes, s * 0.265 + (n - 1) * 0.058, 2.55 - Math.abs(n - 1) * 0.031, 0.559, 0.061, 0.037, 0.042, 0)
      continue
    }
    if (fig.eyes === 5) {
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * 0.4
        blob(eyes, s * 0.269 + Math.sin(angle) * 0.062, 2.54 + Math.cos(angle) * 0.062, 0.583, 0.041, 0.079, 0.046, -angle)
      }
      continue
    }
    if (fig.eyes === 1 || fig.eyes === 4) blob(skinWhite, s * 0.28, 2.53, 0.55, 0.145, fig.eyes === 1 ? 0.158 : 0.116, 0.082)
    const heights = [0.107, 0.117, 0.057, 0, 0.081]
    blob(eyes, s * 0.266, 2.55, 0.574, fig.eyes === 2 ? 0.095 : 0.073, heights[fig.eyes], 0.07, s * (fig.eyes === 2 ? -0.24 : 0.12))
    if (fig.eyes !== 2) blob(skinWhite, s * 0.263 - 0.017, 2.584, 0.634, 0.023, 0.032, 0.015)
    if (fig.eyes === 4) blob(eyes, s * 0.29, 2.748, 0.535, 0.128, 0.041, 0.045, s * 0.26)
  }

  currentParent = headContainer
  const noseSizes = [[0.085, 0.066, 0.103], [0.112, 0.080, 0.115], [0.072, 0.114, 0.113], [0.118, 0.056, 0.092], [0.082, 0.093, 0.127]]
  const noseColor = partColor(fig, 'nose')
  if (!external('nose', noseColor, [0, 2.423, 0.583], noseSizes[fig.nose])) blob(noseColor, 0, 2.423, 0.583, ...noseSizes[fig.nose])

  const mouthColor = partColor(fig, 'mouth')
  const mouthSizes = [[0.12, 0.04, 0.065], [0.15, 0.075, 0.063], [0.056, 0.059, 0.061], [0.12, 0.029, 0.059], [0.14, 0.055, 0.06]]
  if (!external('mouth', mouthColor, [0, 2.28, 0.543], mouthSizes[fig.mouth])) {
    blob(mouthColor, 0, 2.28, 0.543, ...mouthSizes[fig.mouth], fig.mouth === 3 ? 0.15 : 0)
    if (fig.mouth === 0) for (const s of sides) blob(mouthColor, s * 0.092, 2.298, 0.54, 0.043, 0.021, 0.054, s * 0.45)
    if (fig.mouth === 1 || fig.mouth === 4) blob(skinWhite, 0, 2.290, 0.592, 0.101, 0.026, 0.031)
  }

  blob(dye, 0, 2.83, -0.19, 0.769, 0.56, 0.53)
  const hairSizes = [[0.79, 0.48, 0.62], [0.80, 0.55, 0.64], [0.75, 0.39, 0.64], [0.83, 0.47, 0.64], [0.74, 0.57, 0.62], [0.92, 0.57, 0.61]]
  if (fig.hair === 6) {
    const fitted = external('hair', dye, [0, 2.48, -0.28], [0.83, 1.02, 0.49])
    for (const [index, side] of sides.entries()) {
      mesh(longHairLocks[index], dye, [0, 0, 0], [1, 1, 1])
      blob(dye, side * 0.29, 3.18, 0.28, 0.45, 0.21, 0.39, side * -0.27)
      if (!fitted) blob(dye, side * 0.38, 2.33, -0.42, 0.39, 0.93, 0.32, side * 0.08)
    }
  } else if (external('hair', dye, [0, 3.02, 0.04], hairSizes[fig.hair])) {
    blob(dye, 0, 3.03, 0.012, 0.695, 0.375, 0.557)
    if (fig.hair === 4) blob(dye, 0, 3.42, -0.035, 0.135, 0.104, 0.125)
    if (fig.hair === 5) for (const s of sides) blob(dye, s * 0.51, 3.381, -0.046, 0.148, 0.14, 0.15)
  } else {
    switch (fig.hair) {
      case 1:
        for (let n = 0; n < 9; n++) {
          const t = n * Math.PI * 2 / 9
          blob(dye, Math.cos(t) * 0.55, 3.06 + Math.sin(n * 2.13) * 0.08, Math.sin(t) * 0.31 + 0.04, 0.27, 0.28, 0.34)
        }
        blob(dye, 0, 3.25, 0.02, 0.49, 0.285, 0.52)
        break
      case 2:
        blob(dye, 0, 3.04, 0.02, 0.75, 0.28, 0.61)
        blob(dye, 0.21, 3.12, 0.37, 0.53, 0.22, 0.32, -0.27)
        break
      case 3:
        for (const s of sides) {
          blob(dye, s * 0.64, 2.63, 0.07, 0.224, 0.62, 0.38, s * -0.16)
          blob(dye, s * 0.27, 3.075, 0.29, 0.55, 0.24, 0.35, s * 0.20)
        }
        break
      case 4:
        blob(dye, 0, 3.04, 0.16, 0.72, 0.32, 0.47)
        blob(dye, 0.07, 3.36, -0.27, 0.30, 0.31, 0.29)
        blob(dye, -0.27, 3.02, 0.41, 0.39, 0.19, 0.30, 0.48)
        break
      case 5:
        blob(dye, 0, 3.02, 0.05, 0.73, 0.40, 0.58)
        for (const s of sides) blob(dye, s * 0.65, 3.32, -0.02, 0.31, 0.29, 0.30)
        break
      default:
        blob(dye, -0.28, 3.045, 0.31, 0.57, 0.25, 0.4, 0.42)
        blob(dye, 0.41, 3.00, 0.28, 0.37, 0.26, 0.36, -0.55)
    }
  }

  if (fig.extras) {
    limb = fig.extras === 5 ? null : 'head'
    currentParent = fig.extras === 5 ? figure : headContainer
    const placements = [
      null, [[0, 2.55, 0.60], [0.575, 0.21, 0.105]], [[0, 2.91, 0.31], [0.77, 0.14, 0.36]],
      [[0.51, 3.07, 0.38], [0.22, 0.16, 0.13]], [[0, 2.77, -0.04], [0.83, 0.61, 0.47]],
      [[0.22, 1.22, 0.37], [0.29, 0.24, 0.14]], [[0.42, 3.04, 0.52], [0.30, 0.17, 0.17]]
    ]
    const color = partColor(fig, 'extras')
    if (!external('extras', color, ...placements[fig.extras])) {
      switch (fig.extras) {
        case 1:
          for (const s of sides) ring(color, s * 0.268, 2.55, 0.61, 0.192, 0.156, 0.32)
          blob(color, 0, 2.58, 0.632, 0.11, 0.024, 0.067)
          break
        case 2:
          ring(color, 0, 2.94, 0.06, 0.67, 0.43, 0.86, -0.15)
          break
        case 3:
          for (const s of sides) blob(color, 0.48 + s * 0.11, 3.06, 0.42, 0.15, 0.088, 0.11, s * -0.58)
          blob(rubber, 0.48, 3.06, 0.45, 0.068, 0.072, 0.071)
          break
        case 4:
          ring(color, 0, 2.77, -0.038, 0.74, 0.53, 0.56)
          for (const s of sides) {
            blob(color, s * 0.74, 2.54, 0.005, 0.151, 0.245, 0.18)
            blob(pupil, s * 0.79, 2.54, 0.015, 0.128, 0.18, 0.13)
          }
          break
        case 5:
          blob(color, 0, 1.47, 0.361, 0.078, 0.48, 0.076, 0.57)
          blob(color, 0.198, 1.20, 0.365, 0.307, 0.22, 0.151, -0.12)
          blob(dark, 0.2, 1.26, 0.494, 0.041, 0.048, 0.037)
          break
        case 6:
          blob(color, 0.42, 3.06, 0.52, 0.27, 0.095, 0.14, -0.12)
          blob(color, 0.42, 3.13, 0.53, 0.132, 0.12, 0.115)
          for (const x of [0.28, 0.42, 0.56]) blob(rubber, x, 3.04, 0.648, 0.028, 0.027, 0.028)
          break
      }
    }
  }
  if (articulated) {
    const pivots = {
      head: [0, 1.93, 0],
      leftArm: [-0.46, 1.54, 0],
      rightArm: [0.46, 1.54, 0],
      leftLeg: [-0.25, 1.05, 0],
      rightLeg: [0.25, 1.05, 0]
    }
    const rig = {}
    for (const [name, pos] of Object.entries(pivots)) {
      const g = new T.Group()
      g.position.set(...pos)
      figure.add(g)
      rig[name] = g
    }
    figure.updateMatrixWorld(true)
    for (const child of [...figure.children]) {
      const target = rig[child.userData?.limb]
      if (target) target.attach(child)
    }
    figure.userData.rig = rig
  }
  return figure
}

export function printBase() {
  const base = new T.Mesh(button, material('#e2e6ff'))
  base.position.set(0, 0.082, 0.08)
  base.scale.set(0.88, 0.187, 0.63)
  return base
}
