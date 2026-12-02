import * as T from 'three'
import { makeFigure, makeVinylMaterial } from './figurine.js'
import { contactShadow, lightScene, mountRenderer } from './plaza.js'

export function createStudio(node, logoSource) {
  const logo = new Image()
  logo.src = logoSource
  const scene = new T.Scene()
  lightScene(scene)
  const profile = [[0, -0.17], [0.95, -0.17], [1.04, -0.15], [1.10, -0.10], [1.12, -0.045], [1.10, 0.005], [1.04, 0.045], [0.98, 0.052], [0, 0.052]]
  const stand = new T.Mesh(new T.LatheGeometry(profile.map(([radius, height]) => new T.Vector2(radius, height)), 64), makeVinylMaterial(0xe2e8ff))
  stand.scale.z = 0.84
  scene.add(stand)
  const ground = new T.Mesh(
    new T.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
    contactShadow(0x5e72be, 0.43)
  )
  ground.position.set(0.12, -0.172, -0.05)
  ground.scale.set(1.76, 1, 1.34)
  scene.add(ground)
  const turntable = new T.Group()
  turntable.rotation.y = -0.18
  scene.add(turntable)
  const camera = new T.PerspectiveCamera(32, 1, 0.01, 40)
  const { render, renderer } = mountRenderer(node, scene, camera, (width, height) => {
    camera.aspect = width / height
    const compact = height < 320
    camera.position.set(0, 2.38, compact ? 10.1 : width / height < 0.72 ? 9.4 : 8.3)
    camera.lookAt(0, compact ? 1.63 : 1.7, 0)
    camera.updateProjectionMatrix()
  })
  const canvas = renderer.domElement
  let drag
  function rotate(angle) {
    turntable.rotation.y += angle
    render()
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return
    drag = { id: event.pointerId, x: event.clientX }
    canvas.setPointerCapture(event.pointerId)
    canvas.classList.add('is-dragging')
  })
  canvas.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return
    rotate((event.clientX - drag.x) * 0.012)
    drag.x = event.clientX
  })
  canvas.addEventListener('lostpointercapture', () => {
    drag = null
    canvas.classList.remove('is-dragging')
  })
  return {
    setFigure(figure) {
      turntable.clear()
      turntable.add(makeFigure(figure))
      render()
    },
    async png({ badge, caption, social = false } = {}) {
      const savedSize = renderer.getSize(new T.Vector2())
      const savedRatio = renderer.getPixelRatio()
      const savedAspect = camera.aspect
      const savedZ = camera.position.z
      const savedAngle = camera.quaternion.clone()
      const width = social ? 1200 : 1080
      const height = social ? 630 : 1080
      const sceneHeight = height - (caption ? 56 : 0)
      const image = document.createElement('canvas')
      image.width = width
      image.height = height
      const context = image.getContext('2d')
      const sky = context.createRadialGradient(width * 0.5, height * 0.38, 0, width * 0.5, height * 0.50, width * 0.78)
      sky.addColorStop(0, '#fcf9ff')
      sky.addColorStop(0.54, '#e8e9ff')
      sky.addColorStop(1, '#c4d5ff')
      context.fillStyle = sky
      context.fillRect(0, 0, width, height)
      try {
        renderer.setPixelRatio(1)
        renderer.setSize(width, sceneHeight, false)
        camera.aspect = width / sceneHeight
        camera.position.z = 7.9
        camera.lookAt(0, 1.7, 0)
        camera.updateProjectionMatrix()
        render()
        context.drawImage(canvas, 0, 0)
      } finally {
        camera.aspect = savedAspect
        camera.position.z = savedZ
        camera.quaternion.copy(savedAngle)
        camera.updateProjectionMatrix()
        renderer.setPixelRatio(savedRatio)
        renderer.setSize(savedSize.x, savedSize.y, false)
        render()
      }
      await logo.decode()
      const margin = 62
      const logoWidth = 145
      context.drawImage(logo, margin, margin, logoWidth, logoWidth * logo.naturalHeight / logo.naturalWidth)
      if (badge) {
        context.textAlign = 'right'
        context.textBaseline = 'top'
        context.fillStyle = '#4b557d'
        context.font = '600 24px system-ui, sans-serif'
        context.fillText(badge.label, width - margin, margin)
        context.fillStyle = '#0033ff'
        context.font = '750 56px system-ui, sans-serif'
        context.fillText(`#${badge.number}`, width - margin, margin + 29)
      }
      if (caption) {
        const footerY = sceneHeight + 19
        context.textBaseline = 'middle'
        context.textAlign = 'right'
        context.fillStyle = '#4b557d'
        context.font = '500 24px system-ui, sans-serif'
        const detailWidth = Math.min(context.measureText(caption.detail).width, 430)
        context.fillText(caption.detail, width - margin, footerY, detailWidth)
        context.textAlign = 'left'
        context.fillStyle = '#101739'
        context.font = '650 26px system-ui, sans-serif'
        context.fillText(caption.handle, margin, footerY, width - 2 * margin - detailWidth - 28)
      }
      return new Promise((resolve, reject) => image.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image could not be created')), social ? 'image/jpeg' : 'image/png', 0.88))
    },
    rotate,
    reset() {
      turntable.rotation.y = -0.18
      render()
    }
  }
}
