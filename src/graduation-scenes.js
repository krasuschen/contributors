import { createPhotoStage } from './graduation-stage.js'
import { createGraduationPlaza } from './graduation-plaza.js'
import { sceneMessages } from './graduation-scene-messages.js'
import { versionLabel } from './graduation-data.js'
import { saveFile } from './share.js'

export function createGraduationScenes(onMember, onHouse, onExportError, language = 'en') {
  const copy = sceneMessages[language]
  const get = id => document.getElementById(id)
  const photoCanvas = get('stage'), plazaCanvas = get('wander-stage')
  const download = get('download'), motion = get('toggle-walk')
  const plazaTab = get('wander-tab'), photoTab = get('photo-tab')
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let paused = reducedMotion.matches
  let wandering = !history.state?.graduationPhotoView
  let plaza, photo, snapshot
  let selected = 0

  function updateView() {
    for (const [tab, active] of [[plazaTab, wandering], [photoTab, !wandering]]) {
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
      get(tab.getAttribute('aria-controls')).hidden = !active
    }
    motion.hidden = !wandering
    motion.disabled = !plaza
    motion.textContent = paused ? copy.resume : copy.pause
    get('scene-hint').textContent = wandering ? copy.plazaHint : copy.photoHint
    plaza?.setPaused(!wandering || paused)
    if (!wandering && photo) photo.draw(snapshot.contributors, selected)
  }

  for (const tab of [plazaTab, photoTab]) {
    tab.addEventListener('click', () => {
      wandering = tab === plazaTab
      updateView()
    })
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const next = event.key === 'Home' ? plazaTab : event.key === 'End' ? photoTab : (tab === photoTab ? plazaTab : photoTab)
      next.focus()
      next.click()
    })
  }
  motion.addEventListener('click', () => {
    paused = !paused
    updateView()
  })
  reducedMotion.addEventListener('change', event => {
    paused = event.matches
    updateView()
  })

  photoCanvas.addEventListener('click', event => {
    if (!photo) return
    const bounds = photoCanvas.getBoundingClientRect()
    const index = photo.hit((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height)
    if (index >= 0) onMember(index)
  })
  download.addEventListener('click', async () => {
    if (!photo || download.disabled) return
    const active = photo, tag = snapshot.tag
    download.disabled = true
    try {
      const png = await active.exportPng()
      if (photo === active) saveFile(png, `dify-${versionLabel(tag)}-class-photo.png`)
    } catch {
      if (photo === active) onExportError(copy.exportError)
    } finally {
      if (photo === active) download.disabled = false
    }
  })

  function clear() {
    plaza?.dispose()
    plaza = photo = snapshot = null
    motion.disabled = download.disabled = true
  }
  return {
    clear,
    show(data, atlas, index, logo) {
      clear()
      snapshot = data
      selected = index
      photo = createPhotoStage(photoCanvas, atlas, data, logo, language)
      // Initialize the ranked arrangement for export even while the plaza is in view.
      photo.draw(data.contributors, index)
      plaza = createGraduationPlaza(plazaCanvas, atlas, data, { onMember, onHouse, logo, language })
      plaza.select(index)
      download.disabled = false
      updateView()
    },
    select(index) {
      selected = index
      plaza?.select(index)
      if (!wandering && photo) photo.draw(snapshot.contributors, index)
    }
  }
}
