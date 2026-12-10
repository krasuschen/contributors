import { createPhotoStage } from './graduation-stage.js'
import { createGraduationPlaza } from './graduation-plaza.js'
import { photoPRsByMember } from './graduation-merge-feed.js'
import { featuredIssue, issueEncounter, issueLabel, validIssue } from './graduation-issue-links.js'
import { createPhotoPRPopover } from './graduation-photo-prs.js'
import { sceneMessages } from './graduation-scene-messages.js'
import { houseMessages } from './graduation-house-messages.js'
import { releaseScene, setReleaseDestination } from './graduation-navigation.js'
import { versionLabel } from './graduation-data.js'
import { saveFile } from './share.js'

export function createGraduationScenes({ onMember, onHouse, onReview, onNavigate, onExportError, subscribeMerges, loadSnapshot, language }) {
  const copy = sceneMessages[language]
  const get = id => document.getElementById(id)
  const photoCanvas = get('stage'), plazaCanvas = get('wander-stage')
  const photoPRs = createPhotoPRPopover({ language, onReview })
  const download = get('download'), motion = get('toggle-walk'), aquariumMotion = get('aquarium-toggle-walk')
  const tabs = [...get('scene-tabs').querySelectorAll('[role="tab"]')]
  const modes = [...get('scene-modes').querySelectorAll('button')]
  const community = get('community-view'), stageState = get('stage-state'), stageMessage = get('stage-message')
  const receipt = get('plaza-delivery'), deliveryPR = get('delivery-pr')
  const deliveryIssues = get('delivery-issues')
  const deliveryAuthor = get('delivery-author'), deliveryTime = get('delivery-time')
  const queuePanel = get('plaza-queue'), queueSummary = get('plaza-queue-summary')
  const queueList = get('plaza-queue-records'), queueEmpty = get('plaza-queue-empty')
  const hint = get('scene-hint'), houseCopy = houseMessages[language]
  const deliveryHints = { loading: houseCopy.loading, pending: houseCopy.preparing, error: houseCopy.unavailable, empty: copy.noDeliveries }
  const mergeTime = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
  const peopleList = new Intl.ListFormat(language, { type: 'conjunction' })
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
  let stopPhotoMerges, photoRecords, prsByMember, pendingPhotoOpener, photoStatus = 'loading'
  let selected = 0
  let visualMessage = ''
  let visualKind = 'loading'
  let latestDelivery, latestTurn, displayedDelivery
  let deliveryState, gatheringText, queueOwner, queuedRecords

  function photoNote() {
    if (photoStatus === 'ready') return ''
    return photoStatus === 'error' ? copy.photoPRUnavailable : copy.photoPRPending
  }

  function drawPhoto() {
    photo.draw(snapshot.contributors, selected, prsByMember, photoNote())
    photoPRs.update(snapshot.contributors[selected]?.login, prsByMember?.[selected])
    updateHint()
  }

  function syncPhotoFeed(active) {
    if (!active) {
      pendingPhotoOpener = undefined
      photoPRs.hide()
    }
    if (!active || document.hidden) {
      stopPhotoMerges?.()
      stopPhotoMerges = undefined
      if (active) drawPhoto()
      return
    }
    if (stopPhotoMerges) {
      drawPhoto()
      return
    }
    const release = snapshot
    stopPhotoMerges = subscribeMerges(state => {
      if (snapshot !== release || activeScene !== 'photo' || !photo) return
      // A partial response can still be missing a newer merge.
      if (state.status !== 'ready') {
        photoRecords = prsByMember = undefined
      } else if (state.records !== photoRecords) {
        photoRecords = state.records
        prsByMember = photoPRsByMember(release.contributors, photoRecords)
      }
      photoStatus = state.status
      drawPhoto()
      if (pendingPhotoOpener && prsByMember) {
        photoPRs.show(photo.anchor(selected), pendingPhotoOpener)
        pendingPhotoOpener = undefined
      }
    })
  }

  function updateHint() {
    const note = deliveryHints[deliveryState] || copy.deliveryHint
    const gatheringVisible = activeScene === 'plaza' && Boolean(gatheringText)
    hint.dataset.gathering = gatheringVisible ? 'active' : ''
    let text = gatheringVisible ? gatheringText : copy.plazaHint + ' ' + note
    if (activeScene === 'photo') {
      const records = prsByMember?.[selected]
      const detail = photoNote() || (records?.length === 0 ? copy.photoNoPRs(snapshot.contributors[selected].login) : '')
      text = [copy.photoHint, detail].filter(Boolean).join(' ')
    }
    if (hint.textContent !== text) hint.textContent = text
  }

  function showGathering(group) {
    gatheringText = ''
    if (group) {
      const names = group.indices.map(index => '@' + snapshot.contributors[index].login)
      if (group.kind === 'review') {
        gatheringText = copy.reviewGathering(group.numbers[0], names[0], peopleList.format(names.slice(1)))
      } else {
        const prs = names.map((name, index) => `${name} (#${group.numbers[index]})`)
        const participants = peopleList.format(prs)
        gatheringText = group.kind === 'issue'
          ? copy.issueGathering(issueLabel(group.issue, snapshot.repository), participants)
          : copy.nearbyGathering(participants)
      }
    }
    updateHint()
  }

  function issueSummary(record, turn) {
    const issues = record.issues?.filter(validIssue)
    if (!issues?.length) return ''
    const issue = featuredIssue(issues, turn)
    const action = copy.issueActions[issueEncounter(issue)]
    const first = issueLabel(issue, snapshot.repository) + (action ? ' · ' + action : '')
    return copy.linkedIssues + ' · ' + first + (issues.length > 1 ? ' +' + (issues.length - 1) : '')
  }

  function showQueue(index, records) {
    const login = snapshot?.contributors[index]?.login
    queuePanel.hidden = !login || !records
    if (queuePanel.hidden) {
      queuePanel.open = false
      if (queuedRecords) queueList.replaceChildren()
      queueOwner = queuedRecords = undefined
      return
    }
    if (queueOwner === index && queuedRecords === records) return
    const sameOwner = queueOwner === index
    const focus = queueList.contains(document.activeElement) ? document.activeElement.dataset.number : null
    queueSummary.textContent = copy.queueSummary(login, records.length)
    queueEmpty.hidden = records.length > 0
    if (sameOwner && queuedRecords.length === records.length + 1 && records.every((pr, i) => pr === queuedRecords[i + 1])) {
      // Keep the remaining rows in place, including the one a visitor is reading.
      const head = queueList.firstElementChild
      head.remove()
      if (focus === head.dataset.number) (queueList.firstElementChild || queueSummary).focus({ preventScroll: true })
    } else {
      const scroll = sameOwner ? queueList.scrollTop : 0
      const buttons = records.map(pr => {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'house-record'
        button.dataset.number = String(pr.number)
        button.setAttribute('aria-haspopup', 'dialog')
        button.setAttribute('aria-controls', 'graduation-roundtable')
        const number = document.createElement('span')
        number.className = 'house-record-number'
        number.textContent = '#' + pr.number
        const detail = document.createElement('span')
        detail.textContent = pr.title
        const summary = issueSummary(pr)
        if (summary) {
          const issues = document.createElement('span')
          issues.className = 'house-record-meta'
          issues.textContent = summary
          detail.append(document.createElement('br'), issues)
        }
        button.append(number, detail)
        button.addEventListener('click', () => onReview(pr, button))
        return button
      })
      queueList.replaceChildren(...buttons)
      queueList.scrollTop = scroll
      if (focus) (buttons.find(button => button.dataset.number === focus) || buttons[0] || queueSummary).focus({ preventScroll: true })
    }
    queueOwner = index
    queuedRecords = records
  }

  function showDelivery(record, turn = 0) {
    latestDelivery = record
    latestTurn = turn
    // Keep the review target stable while someone is about to open it.
    if (record && displayedDelivery && record.number !== displayedDelivery.number && receipt.matches(':hover, :focus')) return
    displayedDelivery = record
    receipt.hidden = !record
    if (!record) return
    deliveryPR.textContent = `#${record.number} · ${record.title}`
    deliveryIssues.textContent = issueSummary(record, turn)
    deliveryIssues.hidden = !deliveryIssues.textContent
    deliveryAuthor.textContent = record.author ? ' · @' + record.author : ''
    deliveryTime.dateTime = record.mergedAt
    deliveryTime.textContent = mergeTime.format(new Date(record.mergedAt)) + ' UTC'
  }
  receipt.addEventListener('pointerleave', () => showDelivery(latestDelivery, latestTurn))
  receipt.addEventListener('blur', () => showDelivery(latestDelivery, latestTurn))
  receipt.addEventListener('click', () => {
    if (displayedDelivery) onReview(displayedDelivery, receipt)
  })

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
    hint.hidden = !canShowPeople || view !== 'community'
    updateHint()
    if (canShowPeople && wandering && !plaza) {
      plaza = createGraduationPlaza(plazaCanvas, context.atlas, snapshot, {
        onMember, onHouse, onReview, subscribeMerges, onDelivery: showDelivery, onGathering: showGathering, onQueueChange: showQueue, logo: context.logo, language,
        onDeliveryState(state) { deliveryState = state; updateHint() }
      })
      plaza.select(selected)
    }
    plaza?.setPaused(paused, canShowPeople && wandering)
    syncPhotoFeed(canShowPeople && takingPhoto)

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
  document.addEventListener('visibilitychange', () => {
    syncPhotoFeed(Boolean(photo && !visualMessage && activeScene === 'photo'))
  })

  photoCanvas.addEventListener('click', event => {
    if (!photo) return
    const bounds = photoCanvas.getBoundingClientRect()
    const index = photo.hit((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height)
    if (index >= 0) onMember(index, photoCanvas)
    else {
      pendingPhotoOpener = undefined
      photoPRs.hide()
    }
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
    syncPhotoFeed(false)
    photoRecords = prsByMember = undefined
    photoStatus = 'loading'
    photoPRs.update()
    plaza?.dispose()
    showQueue()
    showDelivery(null)
    deliveryState = undefined
    gatheringText = ''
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
    select(index, interactive = false, opener) {
      if (selected !== index) {
        pendingPhotoOpener = undefined
        photoPRs.hide()
      }
      selected = index
      plaza?.select(index)
      if (activeScene === 'photo' && photo) {
        drawPhoto()
        if (interactive) {
          const trigger = opener ?? photoCanvas
          if (prsByMember) photoPRs.show(photo.anchor(selected), trigger)
          else pendingPhotoOpener = trigger
        }
      }
      for (const story of stories.values()) story.select?.(index, interactive)
    }
  }
}
