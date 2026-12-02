import { createStudio } from './studio.js'
import { readShareUrl } from './share.js'

const node = document.querySelector('[data-figure]')
const selection = readShareUrl(node.dataset.figure)
const assets = new URL(new URL(import.meta.url).origin)

function open() {
  try {
    const studio = createStudio(node, new URL('brand/dify.svg', assets))
    studio.setFigure(selection.figure)
    node.classList.add('loaded')
    import('./meshy.js').then(module => module.loadParts(assets.href)).then(() => studio.setFigure(selection.figure)).catch(() => {})
  } catch {
    node.classList.remove('loaded')
  }
}

if (selection) {
  const button = node.querySelector('button')
  if (button) {
    button.hidden = false
    button.addEventListener('click', open, { once: true })
  } else open()
}
