import * as T from 'three'
import { contactShadow } from '../plaza.js'
import {
  FLOOR_Y, LEFT_X, PROP_ANCHORS, RIGHT_X, TANK_D, TANK_H, TANK_W,
  TANK_Z_BACK, TANK_Z_FRONT, TANK_Z_MID, WATER_Y
} from './geometry.js'
import {
  causticTexture, gradientTexture, sandMaterial, stoneMaterial, waterBandTexture, waterTintTexture
} from './materials.js'
import {
  buildBanana, buildBarracks, buildExcursionBoat, buildOutflowPipe, buildPineapple, buildReefStones
} from './props.js'

// Assembles the tank: studio backdrop and table, glass shell, banded water column,
// seabed and its planting, the clickable barracks, and the net/splash effect rigs.
export function createAquariumDiorama(scene) {
  // Studio backdrop: a soft wall far behind the tank so the frame never reads as empty blue.
  const backdrop = new T.Mesh(
    new T.PlaneGeometry(90, 54),
    new T.MeshBasicMaterial({ map: gradientTexture([[0, '#fbfcff'], [0.55, '#edf1fb'], [1, '#dfe6f6']]) })
  )
  backdrop.position.set(0, FLOOR_Y + 8, TANK_Z_BACK - 24)
  scene.add(backdrop)

  // Studio table the tank stands on, with a soft contact shadow underneath.
  const tableTop = FLOOR_Y - 0.34
  const table = new T.Mesh(
    new T.BoxGeometry(TANK_W + 30, 1.2, TANK_D + 26),
    new T.MeshStandardMaterial({ color: '#edf0f8', roughness: 0.76 })
  )
  table.position.set(0, tableTop - 0.6, TANK_Z_MID + 7)
  scene.add(table)

  const tankShadow = new T.Mesh(new T.PlaneGeometry(TANK_W + 4.4, TANK_D + 3.6), contactShadow('#8d9bc0', 0.46))
  tankShadow.rotation.x = -Math.PI / 2
  tankShadow.position.set(0.5, tableTop + 0.012, TANK_Z_MID + 0.5)
  scene.add(tankShadow)

  // Plinth directly under the glass.
  const plinth = new T.Mesh(
    new T.BoxGeometry(TANK_W + 0.9, 0.34, TANK_D + 0.9),
    new T.MeshStandardMaterial({ color: '#e4e9f5', roughness: 0.66 })
  )
  plinth.position.set(0, tableTop + 0.17, TANK_Z_MID)
  scene.add(plinth)

  // Light, desaturated water body: the deep navy gradient read as a different design system.
  const waterMat = new T.MeshBasicMaterial({ map: waterBandTexture() })
  const backWall = new T.Mesh(new T.PlaneGeometry(TANK_W, TANK_H), waterMat)
  backWall.position.set(0, FLOOR_Y + TANK_H / 2, TANK_Z_BACK)
  scene.add(backWall)
  // Inward-facing side walls close the water body. Their back faces cull away, so the
  // tank stays see-through from outside while the interior reads as a filled volume.
  const innerSideGeo = new T.PlaneGeometry(TANK_D, TANK_H)
  for (const sx of [LEFT_X, RIGHT_X]) {
    const wall = new T.Mesh(innerSideGeo, waterMat)
    wall.position.set(sx, FLOOR_Y + TANK_H / 2, TANK_Z_MID)
    wall.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2
    scene.add(wall)
  }

  const sandGeo = new T.PlaneGeometry(TANK_W - 0.08, TANK_D - 0.08, 32, 16)
  sandGeo.rotateX(-Math.PI / 2)
  const sandPos = sandGeo.attributes.position
  for (let i = 0; i < sandPos.count; i++) {
    const x = sandPos.getX(i), z = sandPos.getZ(i)
    sandPos.setY(i, Math.sin(x * 0.45) * 0.14 + Math.cos(z * 0.7 + x * 0.2) * 0.12 + (z < 0 ? 0.2 : 0))
  }
  sandGeo.computeVertexNormals()
  const sand = new T.Mesh(sandGeo, sandMaterial({ base: '#ded2b6', repeat: 4 }))
  sand.position.set(0, FLOOR_Y + 0.2, TANK_Z_MID)
  scene.add(sand)

  // Animated caustic light pooling on the sand.
  const causticTex = causticTexture()
  const caustics = new T.Mesh(
    new T.PlaneGeometry(TANK_W - 0.2, TANK_D - 0.2),
    new T.MeshBasicMaterial({ map: causticTex, transparent: true, opacity: 0.07, blending: T.AdditiveBlending, depthWrite: false })
  )
  caustics.rotation.x = -Math.PI / 2
  caustics.position.set(0, FLOOR_Y + 0.46, TANK_Z_MID)
  scene.add(caustics)

  const pebbleGeo = new T.SphereGeometry(1, 14, 10)
  const pebbleMats = [
    stoneMaterial({ base: '#c3bca7', seed: 71, contrast: 0.24 }),
    stoneMaterial({ base: '#b7bfcd', seed: 83, contrast: 0.24 })
  ]
  for (let i = 0; i < 16; i++) {
    const px = LEFT_X + 1.2 + ((i * 3.71) % (TANK_W - 2.4))
    const pz = TANK_Z_BACK + 1.1 + ((i * 2.37) % (TANK_D - 2.2))
    const r = 0.18 + (i % 4) * 0.09
    const pebble = new T.Mesh(pebbleGeo, pebbleMats[i % 2])
    pebble.position.set(px, FLOOR_Y + 0.26, pz)
    pebble.scale.set(r * 1.45, r * 0.52, r)
    pebble.rotation.y = i * 0.8
    scene.add(pebble)
  }

  // Crossed kelp blades read as volume from the 3/4 angle; single planes looked like flat decals.
  const kelpBlades = []
  const kelpMats = [
    new T.MeshStandardMaterial({ color: '#6fae9b', roughness: 0.7, side: T.DoubleSide }),
    new T.MeshStandardMaterial({ color: '#5d9c8a', roughness: 0.7, side: T.DoubleSide })
  ]
  const kelpSpots = [
    [-9.1, -2.2, [2.5, 1.7]], [-4.4, 1.5, [1.6, 1.1]],
    [3.6, -2.4, [1.8, 1.3]], [9.5, 2.7, [2.0, 1.4]]
  ]
  for (const [kx, kz, heights] of kelpSpots) {
    heights.forEach((h, bi) => {
      const geo = new T.PlaneGeometry(0.34, h, 1, 7)
      geo.translate(0, h / 2, 0)
      const blade = new T.Mesh(geo, kelpMats[bi % 2])
      blade.position.set(kx + (bi - 1) * 0.3, FLOOR_Y + 0.14, kz + (bi % 2) * 0.3)
      blade.rotation.y = bi * 0.6 + kx * 0.1
      scene.add(blade)
      const cross = new T.Mesh(geo, kelpMats[(bi + 1) % 2])
      cross.position.copy(blade.position)
      cross.rotation.y = blade.rotation.y + Math.PI / 2
      scene.add(cross)
      kelpBlades.push({ geo, h, phase: kx * 0.7 + bi * 1.1 })
    })
  }

  const bubbleCount = 48
  const bubbles = new T.InstancedMesh(
    new T.SphereGeometry(0.11, 10, 8),
    new T.MeshStandardMaterial({ color: '#f0fbff', roughness: 0.08, metalness: 0.12, transparent: true, opacity: 0.55 }),
    bubbleCount
  )
  const bubbleSeeds = Array.from({ length: bubbleCount }, (_, i) => ({
    x: LEFT_X + 0.9 + ((i * 2.93) % (TANK_W - 1.8)),
    z: TANK_Z_BACK + 0.8 + ((i * 1.87) % (TANK_D - 1.6)),
    offset: (i * 0.23) % 1,
    speed: 0.06 + (i % 5) * 0.025,
    scale: 0.45 + (i % 4) * 0.28
  }))
  scene.add(bubbles)

  const centreRocks = new T.Group()
  centreRocks.position.set(-0.6, FLOOR_Y + 0.22, -0.4)
  const rockMat = stoneMaterial({ base: '#aba493', seed: 131, bumpScale: 0.09, cracks: 6 })
  for (const [rx, ry, rz, sx, sy, sz, rr] of [
    [0, 0.26, 0, 1.15, 0.52, 0.9, 0.3], [1.0, 0.16, 0.5, 0.62, 0.3, 0.52, 1.2],
    [-0.85, 0.14, 0.35, 0.5, 0.26, 0.44, 2.1], [0.35, 0.5, -0.2, 0.55, 0.42, 0.5, 0.8]
  ]) {
    const rock = new T.Mesh(new T.SphereGeometry(1, 14, 10), rockMat)
    rock.position.set(rx, ry, rz)
    rock.scale.set(sx, sy, sz)
    rock.rotation.set(0.1, rr, 0.08)
    centreRocks.add(rock)
  }
  scene.add(centreRocks)

  scene.add(buildOutflowPipe())
  scene.add(buildReefStones())
  scene.add(buildPineapple())
  const barracks = buildBarracks()
  scene.add(barracks.group)

  // Soft shadows anchor the props to the sand. Size is per prop; `dx` only shifts the
  // patch where a prop's mass sits off its own origin (the stones lean left of theirs).
  for (const [anchor, sw, sd, dx = 0] of [
    [PROP_ANCHORS.outflowPipe, 2.6, 2.2],
    [PROP_ANCHORS.reefStones, 3.6, 2.2, -0.45],
    [PROP_ANCHORS.pineapple, 1.6, 1.5],
    [PROP_ANCHORS.barracks, 5.2, 3.8]
  ]) {
    const shade = new T.Mesh(new T.PlaneGeometry(sw, sd), contactShadow('#6d80ab', 0.46))
    shade.rotation.x = -Math.PI / 2
    shade.position.set(anchor.x + dx + 0.3, FLOOR_Y + 0.52, anchor.z + 0.35)
    scene.add(shade)
  }

  // Animated water surface, read as a real opening from above.
  const surfaceGeo = new T.PlaneGeometry(TANK_W - 0.04, TANK_D - 0.04, 28, 12)
  surfaceGeo.rotateX(-Math.PI / 2)
  const waterSurface = new T.Mesh(surfaceGeo, new T.MeshStandardMaterial({
    color: '#8fc8ef', roughness: 0.46, metalness: 0, transparent: true, opacity: 0.6,
    side: T.DoubleSide, depthWrite: false
  }))
  waterSurface.position.set(0, WATER_Y, TANK_Z_MID)
  waterSurface.renderOrder = 3
  scene.add(waterSurface)

  // A single tint pane in front of the water column replaces the hard-edged god-ray planes.
  const tintMat = new T.MeshBasicMaterial({
    map: waterTintTexture(), transparent: true, depthWrite: false
  })
  const tintCapMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  const waterTint = new T.Mesh(
    new T.BoxGeometry(TANK_W - 0.04, TANK_H, TANK_D - 0.04),
    [tintMat, tintMat, tintCapMat, tintCapMat, tintMat, tintMat]
  )
  waterTint.position.set(0, FLOOR_Y + TANK_H / 2, TANK_Z_MID)
  waterTint.renderOrder = 4
  scene.add(waterTint)

  // Glass panes plus a rimless frame: the top rim is what makes it read as a tank.
  const glassMat = new T.MeshPhysicalMaterial({
    color: '#e8f6ff', roughness: 0.06, metalness: 0.04, transparent: true, opacity: 0.1,
    depthWrite: false, side: T.DoubleSide
  })
  const frontPane = new T.Mesh(new T.PlaneGeometry(TANK_W, TANK_H), glassMat)
  frontPane.position.set(0, FLOOR_Y + TANK_H / 2, TANK_Z_FRONT)
  frontPane.renderOrder = 5
  scene.add(frontPane)
  const sideGeo = new T.PlaneGeometry(TANK_D, TANK_H)
  for (const sx of [LEFT_X, RIGHT_X]) {
    const side = new T.Mesh(sideGeo, glassMat)
    side.position.set(sx, FLOOR_Y + TANK_H / 2, TANK_Z_MID)
    side.rotation.y = Math.PI / 2
    side.renderOrder = 5
    scene.add(side)
  }

  const frameMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.26, metalness: 0.2 })
  const rimMat = new T.MeshStandardMaterial({ color: '#f7f9ff', roughness: 0.22, metalness: 0.24 })
  const bar = (w, h, d, x, y, z, mat) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat || frameMat)
    mesh.position.set(x, y, z)
    scene.add(mesh)
    return mesh
  }
  for (const y of [WATER_Y + 0.28, FLOOR_Y]) {
    const mat = y > FLOOR_Y ? rimMat : frameMat
    bar(TANK_W + 0.26, 0.16, 0.16, 0, y, TANK_Z_FRONT, mat)
    bar(TANK_W + 0.26, 0.16, 0.16, 0, y, TANK_Z_BACK, mat)
    bar(0.16, 0.16, TANK_D + 0.26, LEFT_X, y, TANK_Z_MID, mat)
    bar(0.16, 0.16, TANK_D + 0.26, RIGHT_X, y, TANK_Z_MID, mat)
  }
  for (const sx of [LEFT_X, RIGHT_X]) {
    for (const sz of [TANK_Z_BACK, TANK_Z_FRONT]) {
      bar(0.14, TANK_H + 0.44, 0.14, sx, FLOOR_Y + TANK_H / 2 + 0.14, sz)
    }
  }

  // Placed by the stage every frame; the initial transform would only be a stale duplicate.
  const boat3d = buildExcursionBoat()
  scene.add(boat3d.group)

  const netLineGeo = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()])
  const netLine = new T.Line(netLineGeo, new T.LineBasicMaterial({ color: '#ffffff' }))
  netLine.visible = false
  scene.add(netLine)

  const netMesh = new T.Mesh(
    new T.IcosahedronGeometry(0.56, 1),
    new T.MeshStandardMaterial({ color: '#0033ff', wireframe: true, transparent: true, opacity: 0.85 })
  )
  netMesh.visible = false
  scene.add(netMesh)

  const splashRing = new T.Mesh(
    new T.TorusGeometry(0.45, 0.06, 10, 24),
    new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 })
  )
  splashRing.rotation.x = Math.PI / 2
  splashRing.visible = false
  scene.add(splashRing)

  const bananaMesh = buildBanana()
  bananaMesh.visible = false
  scene.add(bananaMesh)

  // Only Y is ever written on these vertices, so their X/Z phase terms are fixed for the
  // life of the scene. Precomputing them keeps the wave update to one write per vertex.
  const surfacePos = surfaceGeo.attributes.position
  const surfacePhaseX = new Float32Array(surfacePos.count)
  const surfacePhaseZ = new Float32Array(surfacePos.count)
  for (let i = 0; i < surfacePos.count; i++) {
    surfacePhaseX[i] = surfacePos.getX(i) * 0.72
    surfacePhaseZ[i] = surfacePos.getZ(i) * 1.3
  }
  for (const k of kelpBlades) {
    const kp = k.geo.attributes.position
    k.frac = new Float32Array(kp.count)
    for (let i = 0; i < kp.count; i++) k.frac[i] = kp.getY(i) / k.h
  }

  const dummy = new T.Object3D()
  let normalTick = 0
  function updateEnvironment(time, reducedMotion) {
    const t = reducedMotion ? 0 : time

    const sp = surfacePos
    for (let i = 0; i < sp.count; i++) {
      sp.setY(i, Math.sin(surfacePhaseX[i] + t * 2.4) * 0.075 + Math.cos(surfacePhaseZ[i] - t * 1.8) * 0.045)
    }
    sp.needsUpdate = true
    // Normals are the expensive half of the wave update; a third of the rate is visually identical.
    if (normalTick++ % 3 === 0) surfaceGeo.computeVertexNormals()

    causticTex.offset.set(Math.sin(t * 0.09) * 0.25, t * 0.028)
    barracks.flag.rotation.y = Math.sin(t * 3.2) * 0.16

    for (const k of kelpBlades) {
      const kp = k.geo.attributes.position
      for (let i = 0; i < kp.count; i++) {
        const frac = k.frac[i]
        kp.setX(i, (i % 2 === 0 ? -0.17 : 0.17) + Math.sin(t * 1.9 + k.phase + frac * 1.6) * 0.32 * frac * frac)
      }
      kp.needsUpdate = true
    }

    for (let i = 0; i < bubbleCount; i++) {
      const b = bubbleSeeds[i]
      const progress = (b.offset + t * b.speed) % 1
      const y = FLOOR_Y + 0.35 + progress * (TANK_H - 0.55)
      dummy.position.set(b.x + Math.sin(t * 2.1 + i) * 0.12, y, b.z)
      dummy.scale.setScalar(b.scale * (0.7 + progress * 0.45))
      dummy.updateMatrix()
      bubbles.setMatrixAt(i, dummy.matrix)
    }
    bubbles.instanceMatrix.needsUpdate = true
  }

  return {
    barracksGroup: barracks.group,
    boatGroup: boat3d.group,
    boatTurret: boat3d.turret,
    boatMuzzle: boat3d.muzzle,
    netLine,
    netMesh,
    splashRing,
    bananaMesh,
    updateEnvironment
  }
}
