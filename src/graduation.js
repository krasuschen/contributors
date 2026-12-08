import './graduation-view.js'
import './style.css'
import './graduation.css'
import { graduationLanguage } from './graduation-language.js'
import { graduationReleaseMessages } from './graduation-release-messages.js'
import { createGraduationScenes } from './graduation-scenes.js'
import { createGraduationHouse } from './graduation-house.js'
import { drawPortrait } from './graduation-stage.js'
import { createMergeFeed } from './graduation-merge-feed.js'
import { linkedReviewNumber, reviewLink } from './graduation-roundtable-data.js'
import { messages as siteMessages } from './locale.js'
import { updateSiteNavigation } from './site-navigation.js'
import { bindSiteNavigation } from './site-navigation-controls.js'
import { claimForMember, indexClaims, loadPublicClaims } from './public-claims.js'
import { createGraduationSnapshotLoader, loadGraduationManifest, observeGraduationManifest, resolveGraduationRelease, versionLabel } from './graduation-data.js'
import { isGraduationTag } from './graduation-releases.js'

const messages = graduationReleaseMessages(graduationLanguage)
const get = id => document.getElementById(id)
const portrait = document.querySelector('.portrait')
const roster = document.querySelector('.graduation-roster')
const selection = document.querySelector('.graduation-selection')
const list = get('list')
const search = get('search')
const release = get('release')
const editionSteps = [[-1, get('release-newer')], [1, get('release-older')]]
const rosterResults = get('roster-results')
const photoPanel = get('photo-panel')
const loadSnapshot = createGraduationSnapshotLoader()
const status = get('status')
const releaseState = get('release-state')
const releaseRetry = get('release-retry')
const releaseLink = get('release-link')
const archiveLink = get('release-archive')
const openHouse = get('open-house')
const siteNav = document.querySelector('[data-site-nav]')
const chooseRelease = new Option(messages.chooseRelease)
chooseRelease.disabled = true
releaseRetry.textContent = messages.retry
const feed = createMergeFeed()
let openedReview

function syncReleaseNavigation() {
  updateSiteNavigation(siteNav, {
    language: graduationLanguage,
    releaseUrl: location.href,
    legacyPhoto: history.state?.graduationPhotoView
  })
}

function setReviewRoute(value) {
  openedReview = value
  const url = new URL(location.href)
  if (value) url.searchParams.set('review', String(value))
  else url.searchParams.delete('review')
  if (url.href !== location.href) history.replaceState(history.state, '', url)
  syncReleaseNavigation()
}

function dismissReview() {
  setReviewRoute(house.isOpen ? 'list' : null)
}

let roundtable, roundtableJob, pendingReview
function loadRoundtable() {
  roundtableJob ??= import('./graduation-roundtable.js').then(({ createRoundtable }) => {
    roundtable = createRoundtable({
      language: graduationLanguage,
      subscribeMerges: feed.subscribe,
      onDismiss: dismissReview,
      async getAtlas(members, signal) {
        const [{ fallback, createClaimedAtlas }, published] = await Promise.all([loadAtlas(), currentClaims])
        signal.throwIfAborted()
        return fallback && createClaimedAtlas(assetBase, fallback, members, published || claims, signal)
      }
    })
    return roundtable
  }).catch(error => {
    roundtableJob = null
    throw error
  })
  return roundtableJob
}

async function onReview(record, trigger) {
  if (!snapshot || (pendingReview && pendingReview.trigger === trigger)) return
  const job = { data: snapshot, trigger }
  pendingReview = job
  trigger?.setAttribute('aria-busy', 'true')
  const insideList = house.isOpen
  setReviewRoute(record.number)
  try {
    const dialog = await loadRoundtable()
    if (pendingReview === job && snapshot === job.data && openedReview === record.number && (!insideList || house.isOpen)) {
      dialog.open(record, snapshot, trigger)
    }
  } catch {
    if (pendingReview === job && openedReview === record.number) {
      dismissReview()
      if (house.isOpen) house.showError(messages.reviewUnavailable)
      else setStatus(messages.reviewUnavailable, 'error')
    }
  } finally {
    if (pendingReview === job) pendingReview = null
    trigger?.removeAttribute('aria-busy')
  }
}
const house = createGraduationHouse(openHouse, graduationLanguage, feed, onReview, dismissReview, {
  onOpen: setReviewRoute, releasePicker: get('release-picker')
})
const scenes = createGraduationScenes({
  onMember: (index, opener) => selectMember(index, true, true, opener), onHouse: house.open, onReview, onNavigate: syncReleaseNavigation,
  onExportError: message => setStatus(message, 'error'),
  subscribeMerges: feed.subscribe, loadSnapshot, language: graduationLanguage
})

const assetBase = new URL('./', document.baseURI).href
const brandLogo = document.querySelector('.brand img')
const claimsUrl = new URL('/api/claims', document.baseURI)
let directory
let pending
let atlas
let atlasJob
let claims = indexClaims()
let currentClaims, lastPublication
let renderedLooks
let snapshot, displayedEntry
let selected = 0
let ranks = []
let ties = new Map()
let rosterRows = [], activeRow

function memberRow(index, { login, count }) {
  const row = document.createElement('button')
  row.type = 'button'
  row.className = 'roster-figure member'
  row.dataset.index = String(index)
  row.setAttribute('aria-label', messages.memberLabel(login, count, ranks[index], ties.get(count) > 1))
  for (const [tag, text] of [['span', messages.number(ranks[index])], ['strong', login], ['b', messages.number(count)]]) {
    const cell = document.createElement(tag)
    cell.textContent = text
    row.append(cell)
  }
  return row
}

function renderRows() {
  const query = search.value.trim().replace(/^@/, '').toLowerCase()
  let found = 0
  const fragment = document.createDocumentFragment()
  activeRow = undefined
  for (const [index, entry] of rosterRows.entries()) {
    if (!entry.lookup.includes(query)) continue
    const row = entry.row ??= memberRow(index, entry.member)
    row.setAttribute('aria-pressed', String(index === selected))
    if (index === selected) activeRow = row
    fragment.append(row)
    found++
  }
  if (!found) {
    const empty = document.createElement('p')
    empty.className = 'empty'
    empty.textContent = query ? messages.noMatchingLogin : messages.noAttributedCommits
    fragment.append(empty)
  }
  list.replaceChildren(fragment)
  const result = query ? (found ? messages.found(found) : messages.noMatchingLogin) : ''
  if (rosterResults.textContent !== result) rosterResults.textContent = result
}

function selectMember(index, locate = false, interactive = false, opener) {
  const member = snapshot?.contributors[index]
  if (!member) return
  selected = index
  get('name').textContent = `@${member.login}`
  get('position').textContent = messages.position(member.count, ranks[index], ties.get(member.count) > 1)
  get('commit').href = member.url
  if (atlas) drawPortrait(portrait, atlas.spriteFor(member.login, index, member.githubId))

  if (locate && search.value) {
    search.value = ''
    renderRows()
  }
  const nextRow = rosterRows[index]?.row
  if (activeRow !== nextRow) {
    activeRow?.setAttribute('aria-pressed', 'false')
    nextRow?.setAttribute('aria-pressed', 'true')
    activeRow = nextRow
  }
  if (locate && activeRow?.parentElement === list) {
    list.scrollTop += activeRow.getBoundingClientRect().top - list.getBoundingClientRect().top
      - (list.clientHeight - activeRow.clientHeight) / 2
  }
  scenes.select(index, interactive, opener)
}

function showEdition(tag, publishedAt, countedCommits) {
  const label = tag ? versionLabel(tag) : ''
  const version = get('release-version')
  if (version.textContent !== label) version.textContent = label
  get('heading-fallback').hidden = Boolean(label)
  get('heading-release').hidden = !label
  document.title = label ? `Dify ${label} · ${siteMessages[graduationLanguage].releasesNav}`
    : `Dify · ${siteMessages[graduationLanguage].releasesNav}`
  const date = get('release-date')
  date.hidden = !publishedAt
  if (publishedAt) {
    const time = date.querySelector('time')
    time.dateTime = publishedAt
    time.textContent = messages.published(messages.date(new Date(publishedAt)))
  }
  const commits = get('release-commits')
  commits.hidden = countedCommits == null
  if (countedCommits != null) commits.textContent = messages.commits(countedCommits)
}

function showReleaseLinks(tag, repository = directory?.repository ?? __SOURCE_REPOSITORY__) {
  const archive = `https://github.com/${repository}/releases`
  archiveLink.href = archive
  releaseLink.hidden = !tag
  if (tag) releaseLink.href = `${archive}/tag/${encodeURIComponent(tag)}`
  else releaseLink.removeAttribute('href')
}

function openLinkedReview(entry, opener = openHouse) {
  const locationUrl = new URL(location.href)
  if (!locationUrl.searchParams.has('review')) return
  if (locationUrl.searchParams.get('review') === 'list') {
    house.open(opener)
    return
  }
  const number = linkedReviewNumber(locationUrl)
  if (!number) return dismissReview()
  if (openedReview === number) return
  openedReview = number
  const note = entry.prs?.find(pr => pr.number === number)
  house.openForPR(number, openHouse, note?.url)
}

function showReleaseNotes(entry) {
  displayedEntry = entry
  const { tag, countedCommits } = snapshot
  showEdition(tag, entry.publishedAt, countedCommits)
  const prs = entry.prs || []
  const links = prs.map(({ number, url }) => {
    const link = document.createElement('a')
    link.href = reviewLink(location.href, tag, number).href
    link.textContent = `#${number}`
    link.setAttribute('aria-haspopup', 'dialog')
    link.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      // The note can reference a PR whose merge belongs to a different release.
      // Resolve it against the verified feed before opening its roundtable.
      house.openForPR(number, link, url)
    })
    return link
  })
  get('release-pr-links').replaceChildren(...links.flatMap(link => [link, ' ']))
  get('release-pr-count').textContent = messages.releasePrs(prs.length)
  get('release-prs').hidden = !prs.length
}

function showRoster(data, entry) {
  const previous = snapshot?.contributors[selected]
  const sameRelease = snapshot?.tag === data.tag && snapshot?.repository === data.repository
  const sameRange = sameRelease && snapshot.baseSha === data.baseSha && snapshot.headSha === data.headSha
  const scroll = sameRelease ? list.scrollTop : 0
  if (!sameRelease) {
    search.value = ''
    get('release-prs').open = false
  }
  scenes.clear()
  if (!sameRange) {
    roundtable?.close()
    openedReview = null
  }
  renderedLooks = undefined
  atlas = undefined
  portrait.getContext('2d')?.clearRect(0, 0, portrait.width, portrait.height)
  snapshot = data
  house.setRelease(data)
  const { base, contributors } = data
  showReleaseNotes(entry)
  get('compare').href = data.compareUrl
  get('total').textContent = messages.number(contributors.length)
  get('compare').textContent = base === null ? messages.viewCommits : messages.compare
  get('method').textContent = messages.method(data)

  ranks = []
  ties = new Map()
  contributors.forEach(({ count }, index) => {
    const tied = index > 0 && contributors[index - 1].count === count
    ranks.push(tied ? ranks[index - 1] : index + 1)
    ties.set(count, (ties.get(count) || 0) + 1)
  })
  selected = Math.max(0, contributors.findIndex(member => member.githubId && previous?.githubId
    ? member.githubId === previous.githubId : member.login.toLowerCase() === previous?.login.toLowerCase()))
  rosterRows = contributors.map(member => ({ member, lookup: member.login.toLowerCase() }))
  renderRows()
  list.scrollTop = scroll
  search.disabled = !contributors.length
  roster.hidden = contributors.length === 0
  selection.hidden = contributors.length === 0
  if (contributors.length) selectMember(selected)
  photoPanel.hidden = false
  photoPanel.removeAttribute('data-loading')
  scenes.setVisual(messages.drawing, 'loading')
  for (const id of ['release-credit', 'compare']) get(id).hidden = false
}

function setStatus(message, kind = 'notice', action = null) {
  const returnFocus = document.activeElement === releaseRetry && !action
  const waiting = !snapshot && kind === 'loading'
  photoPanel.toggleAttribute('data-loading', waiting)
  if (waiting) {
    photoPanel.hidden = false
    scenes.setVisual(message, kind)
  }
  if (!snapshot && !waiting) photoPanel.hidden = true
  releaseState.hidden = !message || waiting
  releaseState.dataset.kind = kind
  if (status.textContent !== message) status.textContent = message
  releaseRetry.hidden = !action
  releaseRetry.onclick = action
  if (returnFocus) (release.disabled ? archiveLink : release).focus()
}

function loadAtlas() {
  atlasJob ??= import('./graduation-atlas.js').then(async ({ createGraduationAtlas, createClaimedAtlas }) => {
    const [fallback] = await Promise.all([
      createGraduationAtlas(assetBase).catch(() => null), brandLogo.decode().catch(() => null)
    ])
    return { fallback, createClaimedAtlas }
  }).catch(() => ({ fallback: null }))
  return atlasJob
}

async function paintPhoto(job, published) {
  const { fallback, createClaimedAtlas } = await loadAtlas()
  if (pending !== job) return
  if (!fallback) {
    atlas = null
    scenes.setVisual(messages.cannotDraw, 'error')
    return
  }
  function renderAtlas(next, looks) {
    atlas = next
    renderedLooks = looks
    try {
      scenes.show({ snapshot, atlas, logo: brandLogo, releases: directory.releases, claims, defaultAtlas: fallback, assetBase }, selected)
      const member = snapshot.contributors[selected]
      if (member) drawPortrait(portrait, atlas.spriteFor(member.login, selected, member.githubId))
    } catch {
      scenes.clear()
      atlas = null
      renderedLooks = undefined
      scenes.setVisual(messages.cannotDraw, 'error')
    }
  }

  async function drawWith(index) {
    const looks = JSON.stringify(snapshot.contributors.map(member => claimForMember(index, member)))
    if (atlas && renderedLooks === looks) {
      if (claims !== index) scenes.updateClaims(index)
      claims = index
      return
    }
    const next = await createClaimedAtlas(assetBase, fallback, snapshot.contributors, index, job.controller.signal)
      .catch(() => null)
    if (pending !== job) return
    claims = index
    renderAtlas(next || fallback, next ? looks : undefined)
  }

  // The prepared sheet gives visitors a complete first frame before optional
  // published outfits fetch model files and start the personalized renderer.
  if (!atlas) renderAtlas(fallback, JSON.stringify(snapshot.contributors.map(() => null)))
  const publishedClaims = await published
  if (pending === job) await drawWith(publishedClaims || claims)
}

function syncOptions(releases) {
  const years = new Map()
  const options = []
  if (releases.length) options.push(new Option(messages.followLatest(versionLabel(releases[0].tag)), ''))
  for (const { tag, publishedAt } of releases) {
    const year = new Date(publishedAt).getUTCFullYear()
    if (!years.has(year)) {
      const group = document.createElement('optgroup')
      group.label = messages.year(year)
      options.push(group)
      years.set(year, group)
    }
    years.get(year).append(new Option(versionLabel(tag), tag))
  }
  release.replaceChildren(...options)
  release.disabled = releases.length === 0
}

function clearPhoto() {
  snapshot = null
  displayedEntry = null
  openedReview = null
  renderedLooks = undefined
  roundtable?.close()
  scenes.clear()
  feed.setRelease(null)
  house.setRelease(null)
  photoPanel.hidden = true
  roster.hidden = true
  for (const id of ['release-credit', 'release-prs', 'compare']) get(id).hidden = true
}

async function selectFromUrl({ reuseSnapshot = false, reviewOpener } = {}) {
  const url = new URL(location.href)
  const requested = url.searchParams.get('release')
  const pinned = isGraduationTag(requested) ? requested : null
  if (!directory) {
    syncEditionSteps(-1)
    showReleaseLinks(pinned)
    if (!chooseRelease.isConnected) release.prepend(chooseRelease)
    chooseRelease.selected = true
    showEdition(pinned)
    return
  }
  const entry = resolveGraduationRelease(directory.releases, requested)
  const repository = directory.repository
  if (!entry) {
    syncEditionSteps(-1)
    pending?.controller.abort()
    pending = null
    if (!chooseRelease.isConnected) release.prepend(chooseRelease)
    chooseRelease.selected = true
    clearPhoto()
    const preparing = directory.complete === false
    showReleaseLinks(preparing ? pinned : null, repository)
    showEdition(preparing ? pinned : null)
    const message = preparing ? messages.catalogRetry : requested ? messages.unknownRelease(requested) : messages.noReleases
    setStatus(message, preparing ? 'loading' : 'notice')
    return
  }
  if (requested && requested !== entry.tag) {
    url.searchParams.set('release', entry.tag)
    history.replaceState(history.state, '', url)
    syncReleaseNavigation()
  }
  chooseRelease.remove()
  release.value = requested ? entry.tag : ''
  syncEditionSteps(directory.releases.indexOf(entry))
  showReleaseLinks(entry.tag, repository)
  const key = JSON.stringify([repository, entry.tag, entry.base, entry.updatedAt])
  const displayed = displayedEntry?.tag === entry.tag && snapshot?.repository === repository
  if (pending?.key === key || (reuseSnapshot && displayed)) {
    if (displayed) openLinkedReview(displayedEntry, reviewOpener)
    return
  }
  pending?.controller.abort()
  const job = { key, controller: new AbortController() }
  pending = job
  const claimsSignal = AbortSignal.any([job.controller.signal, AbortSignal.timeout(5000)])
  // Keep already-loaded outfits if the optional public roster is temporarily unavailable.
  const published = loadPublicClaims(claimsUrl, claimsSignal).then(entries => {
    if (pending !== job) return null
    const revision = JSON.stringify(entries)
    if (revision !== lastPublication?.revision) lastPublication = { revision, index: indexClaims(entries) }
    return lastPublication.index
  }).catch(() => null)
  currentClaims = published
  if (snapshot?.tag !== entry.tag || snapshot.repository !== repository) {
    clearPhoto()
    showEdition(entry.tag, entry.publishedAt)
    setStatus(messages.loadingRoster, 'loading')
  }
  try {
    const result = await loadSnapshot(entry, repository, job.controller.signal, () => {
      if (pending !== job) return
      const tag = versionLabel(entry.tag)
      const message = snapshot ? messages.refreshingPhoto : messages.preparingPhoto
      setStatus(message(tag), 'loading')
    })
    if (pending !== job) return
    feed.setRelease(result.snapshot, result.entry.updatedAt)
    if (snapshot && JSON.stringify(snapshot) === JSON.stringify(result.snapshot)) {
      showReleaseNotes(result.entry)
    } else {
      showRoster(result.snapshot, result.entry)
      setStatus('')
    }
    openLinkedReview(result.entry, reviewOpener)
    await paintPhoto(job, published)
    if (pending !== job) return
    setStatus(atlas?.simplified ? messages.simplified : '')
  } catch {
    if (pending !== job) return
    const tag = versionLabel(entry.tag)
    const message = snapshot ? messages.updateFailed(tag) : messages.loadFailed(tag)
    setStatus(message, 'error', selectFromUrl)
  } finally {
    if (pending === job) pending = null
  }
}

function restoreLocation() {
  openedReview = null
  roundtable?.close()
  house.close()
  scenes.restoreLocation()
  selectFromUrl({ reuseSnapshot: true })
}

bindSiteNavigation(siteNav, (url, opener) => {
  if (url.searchParams.get('review') === 'list') {
    setReviewRoute('list')
    selectFromUrl({ reuseSnapshot: true, reviewOpener: opener })
    return
  }
  if (url.href === location.href) return
  history.pushState({ ...history.state, graduationPhotoView: false }, '', url)
  restoreLocation()
})

function syncEditionSteps(index) {
  for (const [offset, button] of editionSteps) {
    button.disabled = index < 0 || !directory?.releases[index + offset]
    if (button.disabled && document.activeElement === button) release.focus({ preventScroll: true })
  }
}

function goToEdition(tag) {
  const url = new URL(location.href)
  if (url.searchParams.has('review')) url.searchParams.set('review', 'list')
  if (tag) url.searchParams.set('release', tag)
  else url.searchParams.delete('release')
  if (url.href === location.href) return
  history.pushState(history.state, '', url)
  restoreLocation()
}
release.addEventListener('change', () => goToEdition(release.value))
for (const [offset, button] of editionSteps) {
  button.addEventListener('click', () => {
    const entry = resolveGraduationRelease(directory.releases, release.value)
    const neighbor = directory.releases[directory.releases.indexOf(entry) + offset]
    if (neighbor) goToEdition(neighbor.tag)
  })
}
window.addEventListener('popstate', restoreLocation)
search.addEventListener('input', () => { if (snapshot) renderRows() })
list.addEventListener('click', event => {
  const row = event.target.closest('.member')
  if (row) selectMember(Number(row.dataset.index), false, true, row)
})

async function loadDirectory() {
  if (!directory) {
    selectFromUrl()
    setStatus(messages.loadingReleases, 'loading')
  }
  let next
  try {
    next = await loadGraduationManifest()
  } catch (error) {
    if (!directory) {
      if (error.retryAfter) {
        setStatus(messages.catalogRetry, 'loading')
      } else {
        let message = messages.catalogFailed
        if (error.missingApi) {
          const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
          message = local ? messages.missingLocalApi : messages.missingApi
        }
        setStatus(message, 'error', refreshDirectory)
      }
    }
    return error.retryAfter
  }
  if (next.complete === false && directory && directory.complete !== false) return next.retryAfter
  if (!directory || directory.repository !== next.repository || JSON.stringify(directory.releases) !== JSON.stringify(next.releases)) {
    syncOptions(next.releases)
    scenes.updateDirectory(next.releases)
  }
  directory = next
  // Resolve against the current URL; the user may have switched during fetch.
  selectFromUrl()
  return next.retryAfter
}

const refreshDirectory = observeGraduationManifest(loadDirectory, document, window)
scenes.restoreLocation()
refreshDirectory()
