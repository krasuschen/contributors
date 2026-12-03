import { createPhotoStage } from './graduation-stage.js'
import { createGraduationPlaza } from './graduation-plaza.js'
import { sceneMessages } from './graduation-scene-messages.js'
import { versionLabel } from './graduation-data.js'
import { createPremiere } from './graduation-premiere.js'
import { createRelay } from './graduation-relay.js'
import { saveFile } from './share.js'

export function createGraduationScenes({ onMember, onHouse, onReview, onSceneChange, onExportError, subscribeMerges, loadSnapshot, language }) {
  const copy = sceneMessages[language]
  const get = id => document.getElementById(id)
  const photoCanvas = get('stage'), plazaCanvas = get('wander-stage')
  const download = get('download'), motion = get('toggle-walk')
  const tabs = [...get('scene-tabs').querySelectorAll('[role="tab"]')]
  const stories = new Map()
  const options = { language, onMember, onHouse, onReview, subscribeMerges, loadSnapshot }
  const factories = { premiere: createPremiere, relay: createRelay }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let paused = reducedMotion.matches
  let activeScene = readScene()
  let plaza, photo, snapshot, context
  let selected = 0

  function readScene() {
    const requested = new URL(location.href).searchParams.get('scene')
    return tabs.find(tab => tab.dataset.scene === requested)?.dataset.scene ||
      (history.state?.graduationPhotoView ? 'photo' : 'plaza')
  }

  function updateView() {
    for (const tab of tabs) {
      const active = tab.dataset.scene === activeScene
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
      get(tab.getAttribute('aria-controls')).hidden = !active
    }
    const wandering = activeScene === 'plaza'
    motion.hidden = !wandering
    motion.disabled = !plaza
    motion.textContent = paused ? copy.resume : copy.pause
    get('scene-hint').textContent = wandering ? copy.plazaHint : activeScene === 'photo' ? copy.photoHint : ''
    plaza?.setPaused(!wandering || paused)
    if (activeScene === 'photo' && photo) photo.draw(snapshot.contributors, selected)
    if (context && Object.hasOwn(factories, activeScene) && !stories.has(activeScene)) {
      const story = factories[activeScene](get(activeScene + '-view'), options)
      stories.set(activeScene, story)
      story.show(context)
      story.select?.(selected)
    }
    for (const [name, story] of stories) story.setActive(name === activeScene)
  }

  function restoreLocation() {
    activeScene = readScene()
    updateView()
    onSceneChange?.()
  }

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => {
      activeScene = tab.dataset.scene
      const url = new URL(location.href)
      url.searchParams.delete('review')
      if (activeScene === 'plaza') url.searchParams.delete('scene')
      else url.searchParams.set('scene', activeScene)
      history.replaceState({ ...history.state, graduationPhotoView: false }, '', url)
      updateView()
      onSceneChange?.()
    })
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      let next = event.key === 'Home' ? 0 : tabs.length - 1
      if (event.key.startsWith('Arrow')) next = (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length
      tabs[next].focus()
      tabs[next].click()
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
    for (const story of stories.values()) story.dispose()
    stories.clear()
    plaza = photo = snapshot = context = null
    motion.disabled = download.disabled = true
  }
  return {
    clear,
    restoreLocation,
    get current() { return activeScene },
    show(next, index) {
      const { snapshot: data, atlas, logo } = next
      const same = snapshot === data
      if (!same) clear()
      context = next
      snapshot = data
      selected = index
      photo = createPhotoStage(photoCanvas, atlas, data, logo, language)
      photo.draw(data.contributors, index)
      if (same && plaza) plaza.setAtlas(atlas)
      else plaza = createGraduationPlaza(plazaCanvas, atlas, data, { onMember, onHouse, logo, language })
      plaza.select(index)
      for (const story of stories.values()) story.show(context)
      download.disabled = false
      updateView()
    },
    updateClaims(claims) {
      if (!context) return
      context = { ...context, claims }
      for (const story of stories.values()) story.show(context)
    },
    updateDirectory(releases) {
      if (!context || context.releases === releases) return
      context = { ...context, releases }
      stories.get('relay')?.show(context)
    },
    select(index) {
      selected = index
      plaza?.select(index)
      if (activeScene === 'photo' && photo) photo.draw(snapshot.contributors, index)
      stories.get('relay')?.select(index)
    }
  }
}
