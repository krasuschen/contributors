import { createPhotoStage } from './graduation-stage.js'
import { createGraduationPlaza } from './graduation-plaza.js'
import { sceneMessages } from './graduation-scene-messages.js'
import { releaseScene, setReleaseDestination } from './graduation-navigation.js'
import { versionLabel } from './graduation-data.js'
import { saveFile } from './share.js'

export function createGraduationScenes({ onMember, onHouse, onReview, onNavigate, onExportError, subscribeMerges, loadSnapshot, language }) {
  const copy = sceneMessages[language]
  const get = id => document.getElementById(id)
  const photoCanvas = get('stage'), plazaCanvas = get('wander-stage')
  const download = get('download'), motion = get('toggle-walk'), aquariumMotion = get('aquarium-toggle-walk')
  const tabs = [...get('scene-tabs').querySelectorAll('[role="tab"]')]
  const modes = [...get('scene-modes').querySelectorAll('button')]
  const community = get('community-view'), stageState = get('stage-state'), stageMessage = get('stage-message')
  const stageRetry = get('stage-retry')
  const stories = new Map()
  const options = { language, onMember, onHouse, onReview, subscribeMerges, loadSnapshot }
  const imports = {
    premiere: () => import('./graduation-premiere.js').then(module => module.createPremiere),
    relay: () => import('./graduation-relay.js').then(module => module.createRelay),
    aquarium: () => import('./graduation-aquarium/index.js').then(module => module.createAquarium)
  }
  const factories = new Map()
  const jobs = new Map()
  const errors = new Set()
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let paused = reducedMotion.matches
  let activeScene = readScene()
  let communityScene = activeScene === 'photo' ? 'photo' : 'plaza'
  let plaza, photo, snapshot, context
  let selected = 0
  let visualMessage = ''
  let visualKind = 'loading'

  function activeView() {
    return Object.hasOwn(imports, activeScene) ? activeScene : 'community'
  }

  function readScene() {
    return releaseScene(new URL(location.href).searchParams, history.state?.graduationPhotoView)
  }

  function loadView(view) {
    if (jobs.has(view) || errors.has(view)) return
    const task = imports[view]().then(factory => {
      factories.set(view, factory)
    }).catch(() => {
      errors.add(view)
    }).finally(() => {
      jobs.delete(view)
      if (view === activeView() && context) updateView()
    })
    jobs.set(view, task)
  }

  function activateStory(view, panel, ready) {
    for (const [name, story] of stories) if (!ready || name !== view) story.setActive(false)
    if (!ready || !factories.has(view) || errors.has(view)) return
    try {
      if (!stories.has(view)) {
        const story = factories.get(view)(panel.querySelector('[data-story]'), options)
        stories.set(view, story)
        story.show(context)
        story.select?.(selected, false)
      }
      stories.get(view).setPaused?.(paused)
      stories.get(view).setActive(true)
    } catch {
      stories.get(view)?.dispose()
      stories.delete(view)
      errors.add(view)
    }
  }

  function updateView() {
    const view = activeView()
    const ready = Boolean(context) && !visualMessage
    const canShowPeople = ready && snapshot.contributors.length > 0
    const empty = ready && view === 'community' && !canShowPeople
    for (const tab of tabs) {
      const active = tab.dataset.view === view
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
      get(tab.getAttribute('aria-controls')).hidden = !active
    }
    for (const mode of modes) {
      const active = mode.dataset.mode === activeScene
      mode.setAttribute('aria-pressed', String(active))
      get(mode.getAttribute('aria-controls')).hidden = !canShowPeople || !active
    }
    const wandering = activeScene === 'plaza'
    const takingPhoto = activeScene === 'photo'
    motion.hidden = !wandering
    motion.disabled = !canShowPeople
    get('walk-pause').hidden = paused
    get('walk-resume').hidden = !paused
    if (aquariumMotion) {
      aquariumMotion.disabled = !canShowPeople
      const aqPause = get('aquarium-walk-pause'), aqResume = get('aquarium-walk-resume')
      if (aqPause) aqPause.hidden = paused
      if (aqResume) aqResume.hidden = !paused
    }
    const roster = get('roster-panel')
    const rosterHost = view === 'aquarium' ? get('aquarium-view') : community
    if (roster && rosterHost && !rosterHost.contains(roster)) rosterHost.append?.(roster)
    download.hidden = !takingPhoto
    if (canShowPeople && takingPhoto && !photo) {
      photo = createPhotoStage(photoCanvas, context.atlas, snapshot, context.logo, language)
      download.disabled = false
    }
    const hint = get('scene-hint')
    hint.hidden = !canShowPeople || view !== 'community'
    const hintText = takingPhoto ? copy.photoHint : copy.plazaHint
    if (hint.textContent !== hintText) hint.textContent = hintText
    if (canShowPeople && wandering && !plaza) {
      plaza = createGraduationPlaza(plazaCanvas, context.atlas, snapshot, { onMember, onHouse, logo: context.logo, language })
      plaza.select(selected)
    }
    plaza?.setPaused(!canShowPeople || !wandering || paused)
    if (canShowPeople && takingPhoto) photo.draw(snapshot.contributors, selected)

    const panel = get(view + '-view')
    const stageHost = panel.querySelector?.('.graduation-stage') ?? panel
    const storySlot = stageHost.querySelector?.('[data-story]')
    if (!stageHost.contains(stageState)) {
      if (panel === community) get('wander-view').before(stageState)
      else if (storySlot) storySlot.before(stageState)
      else stageHost.prepend(stageState)
    }
    activateStory(view, panel, ready)
    const pendingView = ready && view !== 'community' && !stories.has(view)
    if (pendingView && !factories.has(view)) loadView(view)
    const failed = pendingView && errors.has(view)
    const notice = empty ? copy.empty : visualMessage || (pendingView ? (failed ? copy.viewUnavailable : copy.loadingView) : '')
    stageState.hidden = !notice
    stageState.dataset.kind = empty ? 'empty' : pendingView ? (failed ? 'error' : 'loading') : visualKind
    stageRetry.hidden = !failed
    if (stageMessage.textContent !== notice) stageMessage.textContent = notice
  }

  function restoreLocation() {
    activeScene = readScene()
    if (activeView() === 'community') communityScene = activeScene
    updateView()
    onNavigate?.()
  }

  function navigate(scene) {
    if (activeScene === scene) return
    const url = new URL(location.href)
    setReleaseDestination(url.searchParams, scene)
    history.pushState({ ...history.state, graduationPhotoView: false }, '', url)
    restoreLocation()
  }

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => navigate(tab.dataset.view === 'community' ? communityScene : tab.dataset.view))
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      let next = event.key === 'Home' ? 0 : tabs.length - 1
      if (event.key.startsWith('Arrow')) next = (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length
      tabs[next].focus()
      tabs[next].click()
    })
  }
  stageRetry.addEventListener('click', () => {
    const view = activeView()
    errors.delete(view)
    get(view + '-view').focus({ preventScroll: true })
    updateView()
  })
  for (const mode of modes) mode.addEventListener('click', () => navigate(mode.dataset.mode))
  for (const button of [motion, aquariumMotion]) {
    button?.addEventListener('click', () => {
      paused = !paused
      updateView()
    })
  }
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

  function setVisual(message, kind = 'notice') {
    visualMessage = message
    visualKind = kind
    updateView()
  }

  function clear() {
    plaza?.dispose()
    for (const story of stories.values()) story.dispose()
    stories.clear()
    plaza = photo = snapshot = context = null
    motion.disabled = download.disabled = true
    if (aquariumMotion) aquariumMotion.disabled = true
  }
  return {
    clear,
    restoreLocation,
    setVisual,
    show(next, index) {
      const { snapshot: data, atlas } = next
      if (snapshot !== data) clear()
      context = next
      snapshot = data
      selected = index
      photo = null
      download.disabled = true
      plaza?.setAtlas(atlas)
      plaza?.select(index)
      for (const story of stories.values()) story.show(context)
      setVisual('')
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
    select(index, interactive = false) {
      selected = index
      plaza?.select(index)
      if (activeScene === 'photo' && photo) photo.draw(snapshot.contributors, index)
      for (const story of stories.values()) story.select?.(index, interactive)
    }
  }
}
