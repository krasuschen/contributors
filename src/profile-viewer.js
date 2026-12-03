import { createStudio } from './studio.js'
import { readShareUrl } from './share.js'

const node = document.querySelector('[data-figure]')
const selection = readShareUrl(node.dataset.figure)
const assets = new URL(new URL(import.meta.url).origin)
const viewButton = document.querySelector('[data-open-view]')
const controls = node.querySelector('[data-view-controls]')
const status = document.querySelector('[data-view-status]')

function open() {
  try {
    const studio = createStudio(node, new URL('brand/dify.svg', assets))
    studio.setFigure(selection.figure)
    for (const button of controls.querySelectorAll('[data-turn]')) {
      button.addEventListener('click', () => studio.rotate(Number(button.dataset.turn) * Math.PI / 6))
    }
    const restoreFocus = viewButton && document.activeElement === viewButton
    controls.hidden = false
    node.classList.add('loaded')
    if (viewButton) viewButton.hidden = true
    if (restoreFocus) controls.querySelector('button').focus({ preventScroll: true })
    status.textContent = ''
    import('./meshy.js').then(module => module.loadParts(assets.href, selection.figure)).then(() => studio.setFigure(selection.figure)).catch(() => {})
  } catch {
    node.classList.remove('loaded')
    status.textContent = status.dataset.viewStatus
  }
}

if (selection) {
  if (viewButton) {
    viewButton.hidden = false
    viewButton.addEventListener('click', open)
  } else open()
}
