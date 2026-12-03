import { readShareUrl } from './share.js'
import { bindSiteNavigation } from './site-navigation-controls.js'

const nav = document.querySelector('[data-site-nav]')
if (nav) bindSiteNavigation(nav)

const node = document.querySelector('[data-figure]')
const selection = node && readShareUrl(node.dataset.figure)
const assets = new URL(new URL(import.meta.url).origin)
const viewButton = document.querySelector('[data-open-view]')
const controls = node?.querySelector('[data-view-controls]')
const status = document.querySelector('[data-view-status]')
const image = node?.querySelector('img')
const viewLabel = viewButton?.textContent
let studio

function switchView(active) {
  node.classList.toggle('loaded', active)
  const canvas = node.querySelector('canvas')
  if (canvas) canvas.hidden = !active
  controls.hidden = !active
  const staticLabel = image && !image.hidden ? viewButton.dataset.photoLabel : viewButton.dataset.closeLabel
  viewButton.textContent = active ? staticLabel : viewLabel
}

async function toggleView() {
  if (node.classList.contains('loaded')) return switchView(false)
  const restoreFocus = document.activeElement === viewButton
  viewButton.disabled = true
  status.textContent = viewButton.dataset.loadingLabel
  try {
    if (!studio) {
      const { createStudio } = await import('./studio.js')
      studio = createStudio(node, new URL('brand/dify.svg', assets))
      studio.setFigure(selection.figure)
      for (const button of controls.querySelectorAll('[data-turn]')) {
        button.addEventListener('click', () => studio.rotate(Number(button.dataset.turn) * Math.PI / 6))
      }
      void import('./meshy.js').then(module => module.loadParts(assets.href, selection.figure)).then(() => studio.setFigure(selection.figure)).catch(() => {})
    }
    switchView(true)
    if (restoreFocus && [viewButton, document.body].includes(document.activeElement)) {
      controls.querySelector('button').focus({ preventScroll: true })
    }
    status.textContent = ''
  } catch {
    switchView(false)
    status.textContent = status.dataset.viewStatus
  } finally {
    viewButton.disabled = false
    if (restoreFocus && document.activeElement === document.body) viewButton.focus({ preventScroll: true })
  }
}

if (selection && viewButton) {
  viewButton.hidden = false
  viewButton.addEventListener('click', toggleView)
}

if (image) {
  const recoverImage = () => {
    image.hidden = true
    node.querySelector('.figure-placeholder').hidden = false
    if (node.classList.contains('loaded')) switchView(true)
  }
  image.addEventListener('error', recoverImage, { once: true })
  if (image.complete && !image.naturalWidth) recoverImage()
}
