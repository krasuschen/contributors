import './graduation-view.js'
import './style.css'
import './graduation.css'
import { graduationLanguage } from './graduation-language.js'
import { graduationReleaseMessages } from './graduation-release-messages.js'
import { createGraduationScenes } from './graduation-scenes.js'
import { createGraduationHouse } from './graduation-house.js'
import { createClaimedAtlas, createGraduationAtlas, drawPortrait } from './graduation-atlas.js'
import { createMergeFeed } from './graduation-merge-feed.js'
import { createRoundtable } from './graduation-roundtable.js'
import { linkedReviewNumber, reviewLink } from './graduation-roundtable-data.js'
import { updateSiteNavigation } from './site-navigation.js'
import { claimForMember, indexClaims, loadPublicClaims } from './public-claims.js'
import { loadGraduationManifest, loadGraduationSnapshot, observeGraduationManifest, resolveGraduationRelease, versionLabel } from './graduation-data.js'

const messages = graduationReleaseMessages(graduationLanguage)
const get = id => document.getElementById(id)
const portrait = document.querySelector('.portrait')
const selection = document.querySelector('.graduation-selection')
const list = get('list')
const search = get('search')
const release = get('release')
const status = get('status')
const nav = document.querySelector('nav[data-site-nav]')
const heading = document.querySelector('.graduation-toolbar h1')
const feed = createMergeFeed()
let openedReview

function updateNavigation() {
  const url = new URL(location.href)
  const reviewing = url.searchParams.get('review') === 'list' || linkedReviewNumber(url)
  const current = reviewing ? 'reviews' : scenes.current === 'plaza' ? 'roam' : scenes.current
  updateSiteNavigation(nav, { language: graduationLanguage, releasePage: true, url, current })
  heading.textContent = nav.querySelector(`[data-destination="${current}"]`).textContent
  document.title = 'Dify · ' + heading.textContent
}

function setReviewRoute(value) {
  openedReview = value
  const url = new URL(location.href)
  if (value) url.searchParams.set('review', String(value))
  else url.searchParams.delete('review')
  if (url.href !== location.href) history.replaceState(history.state, '', url)
  updateNavigation()
}

function dismissReview() {
  setReviewRoute(house.isOpen ? 'list' : null)
}

const roundtable = createRoundtable({
  language: graduationLanguage,
  onDismiss: dismissReview,
  async getAtlas(members, signal) {
    const [baseAtlas, published] = await Promise.all([defaultAtlas, currentClaims])
    signal.throwIfAborted()
    return baseAtlas && createClaimedAtlas(assetBase, baseAtlas, members, published || claims, signal)
  }
})
function onReview(record, trigger) {
  if (!snapshot) return
  setReviewRoute(record.number)
  roundtable.open(record, snapshot, trigger)
}
const house = createGraduationHouse(get('open-house'), graduationLanguage, feed, onReview, dismissReview, {
  onOpen: setReviewRoute, releasePicker: get('release-picker')
})
const scenes = createGraduationScenes({
  onMember: index => selectMember(index, true), onHouse: house.open, onReview, onSceneChange: updateNavigation,
  onExportError: message => { status.textContent = message },
  subscribeMerges: feed.subscribe, loadSnapshot: loadGraduationSnapshot, language: graduationLanguage
})

const assetBase = new URL('./', document.baseURI).href
const brandLogo = document.querySelector('.brand img')
const defaultAtlas = Promise.all([
  createGraduationAtlas(assetBase).catch(() => null), brandLogo.decode().catch(() => null)
]).then(([result]) => result)
const claimsUrl = new URL('/api/claims', document.baseURI)
let directory
let pending
let atlas
let claims = indexClaims()
let currentClaims, lastPublication
let renderedLooks
let snapshot, displayedEntry
let selected = 0
let ranks = []
let ties = new Map()

function renderRows() {
  const query = search.value.trim().replace(/^@/, '').toLowerCase()
  const rows = []
  for (const [index, { login, count }] of snapshot.contributors.entries()) {
    if (!login.toLowerCase().includes(query)) continue
    const row = document.createElement('button')
    row.type = 'button'
    row.className = 'roster-figure member'
    row.dataset.index = String(index)
    row.setAttribute('aria-label', messages.memberLabel(login, count, ranks[index], ties.get(count) > 1))
    row.setAttribute('aria-pressed', String(index === selected))
    for (const [tag, text] of [['span', messages.number(ranks[index])], ['strong', login], ['b', messages.number(count)]]) {
      const cell = document.createElement(tag)
      cell.textContent = text
      row.append(cell)
    }
    rows.push(row)
  }
  if (!rows.length) {
    const empty = document.createElement('p')
    empty.className = 'empty'
    empty.textContent = query ? messages.noMatchingLogin : messages.noAttributedCommits
    rows.push(empty)
  }
  list.replaceChildren(...rows)
}

function selectMember(index, locate = false) {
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
  for (const row of list.querySelectorAll('.member')) {
    const active = Number(row.dataset.index) === index
    row.setAttribute('aria-pressed', String(active))
    if (active && locate) {
      list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top
        - (list.clientHeight - row.clientHeight) / 2
    }
  }
  scenes.select(index)
}

function releaseHeading(entry) {
  const date = messages.date(new Date(entry.publishedAt))
  return `Dify ${versionLabel(entry.tag)} · ${messages.published(date)}`
}

function openLinkedReview(entry) {
  const locationUrl = new URL(location.href)
  if (!locationUrl.searchParams.has('review')) return
  if (locationUrl.searchParams.get('review') === 'list') {
    house.open(nav.querySelector('[data-destination="reviews"]'))
    return
  }
  const number = linkedReviewNumber(locationUrl)
  if (!number) return dismissReview()
  if (openedReview === number) return
  openedReview = number
  const note = entry.prs?.find(pr => pr.number === number)
  house.openForPR(number, get('open-house'), note?.url)
}

function showReleaseNotes(entry) {
  displayedEntry = entry
  const { repository, tag, contributors, countedCommits } = snapshot
  get('release-link').href = `https://github.com/${repository}/releases/tag/${encodeURIComponent(tag)}`
  get('summary').textContent = `${releaseHeading(entry)} · ${messages.contributions(contributors.length, countedCommits)}`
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
    roundtable.close()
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
  get('total').textContent = messages.members(contributors.length)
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
  renderRows()
  list.scrollTop = scroll
  search.disabled = contributors.length === 0
  selection.hidden = contributors.length === 0
  if (contributors.length) selectMember(selected)
  get('photo-panel').hidden = false
  get('release-notes').hidden = false
}

function retryStatus(message, action) {
  const retry = document.createElement('button')
  retry.type = 'button'
  retry.className = 'text-button'
  retry.textContent = messages.retry
  retry.addEventListener('click', action, { once: true })
  status.replaceChildren(message + ' ', retry)
}

function photoStatus() {
  if (atlas === undefined) return messages.drawing
  if (!atlas) return messages.cannotDraw
  return atlas.simplified ? messages.simplified : ''
}

async function paintPhoto(job, published) {
  const fallback = await defaultAtlas
  if (pending !== job) return
  if (!fallback) {
    atlas = null
    return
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
    atlas = next || fallback
    renderedLooks = next ? looks : undefined
    scenes.show({ snapshot, atlas, logo: brandLogo, releases: directory.releases, claims, defaultAtlas: fallback, assetBase }, selected)
    const member = snapshot.contributors[selected]
    if (member) drawPortrait(portrait, atlas.spriteFor(member.login, selected, member.githubId))
  }
  // A slow roster refresh can replace outfits in place after the square opens.
  if (!atlas && !job.claimsReady) await drawWith(claims)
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
  roundtable.close()
  scenes.clear()
  feed.setRelease(null)
  house.setRelease(null)
  get('photo-panel').hidden = true
  get('release-notes').hidden = true
}

async function selectFromUrl({ reuseSnapshot = false } = {}) {
  if (!directory) return
  const url = new URL(location.href)
  const requested = url.searchParams.get('release')
  const entry = resolveGraduationRelease(directory.releases, requested)
  const repository = directory.repository
  if (!entry) {
    pending?.controller.abort()
    pending = null
    release.selectedIndex = -1
    clearPhoto()
    get('summary').textContent = ''
    status.textContent = requested ? messages.unknownRelease(requested) : messages.noReleases
    return
  }
  if (requested && requested !== entry.tag) {
    url.searchParams.set('release', entry.tag)
    history.replaceState(null, '', url)
    updateNavigation()
  }
  release.value = requested ? entry.tag : ''
  const key = JSON.stringify([repository, entry.tag, entry.base, entry.updatedAt])
  const displayed = displayedEntry?.tag === entry.tag && snapshot?.repository === repository
  if (pending?.key === key || (reuseSnapshot && displayed)) {
    if (displayed) openLinkedReview(displayedEntry)
    return
  }
  pending?.controller.abort()
  const job = { key, controller: new AbortController() }
  pending = job
  const claimsSignal = AbortSignal.any([job.controller.signal, AbortSignal.timeout(5000)])
  // Keep already-loaded outfits if the optional public roster is temporarily unavailable.
  const published = loadPublicClaims(claimsUrl, claimsSignal).then(entries => {
    if (pending !== job) return null
    job.claimsReady = true
    const revision = JSON.stringify(entries)
    if (revision !== lastPublication?.revision) lastPublication = { revision, index: indexClaims(entries) }
    return lastPublication.index
  }).catch(() => null)
  currentClaims = published
  if (snapshot?.tag !== entry.tag || snapshot.repository !== repository) {
    clearPhoto()
    get('summary').textContent = releaseHeading(entry)
    status.textContent = messages.loadingRoster
  }
  try {
    const result = await loadGraduationSnapshot(entry, repository, job.controller.signal, retryAfter => {
      if (pending !== job) return
      status.textContent = retryAfter ? messages.rateLimited(Math.ceil(retryAfter / 60))
        : messages.counting(versionLabel(entry.tag))
    })
    if (pending !== job) return
    feed.setRelease(result.snapshot, result.entry.updatedAt)
    if (snapshot && JSON.stringify(snapshot) === JSON.stringify(result.snapshot)) {
      showReleaseNotes(result.entry)
    } else {
      showRoster(result.snapshot, result.entry)
      status.textContent = photoStatus()
    }
    openLinkedReview(result.entry)
    await paintPhoto(job, published)
    if (pending !== job) return
    status.textContent = photoStatus()
  } catch {
    if (pending !== job) return
    const tag = versionLabel(entry.tag)
    const message = snapshot ? messages.updateFailed(tag) : messages.loadFailed(tag)
    retryStatus(message, selectFromUrl)
  } finally {
    if (pending === job) pending = null
  }
}

function restoreLocation() {
  openedReview = null
  roundtable.close()
  house.close()
  scenes.restoreLocation()
  selectFromUrl({ reuseSnapshot: true })
}

nav.addEventListener('click', event => {
  const link = event.target.closest('a[data-destination]')
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const url = new URL(link.href)
  if (url.origin !== location.origin || url.pathname !== location.pathname) return
  event.preventDefault()
  if (url.href !== location.href) history.pushState({ ...history.state, graduationPhotoView: false }, '', url)
  restoreLocation()
})

release.addEventListener('change', () => {
  const url = new URL(location.href)
  if (url.searchParams.has('review')) url.searchParams.set('review', 'list')
  if (release.value) url.searchParams.set('release', release.value)
  else url.searchParams.delete('release')
  history.pushState(null, '', url)
  restoreLocation()
})
window.addEventListener('popstate', restoreLocation)
search.addEventListener('input', () => { if (snapshot) renderRows() })
list.addEventListener('click', event => {
  const row = event.target.closest('.member')
  if (row) selectMember(Number(row.dataset.index))
})

async function loadDirectory() {
  if (!directory) status.textContent = messages.loadingReleases
  let next
  try {
    next = await loadGraduationManifest()
  } catch (error) {
    if (!directory) {
      let message = error.retryAfter ? messages.catalogRetry : messages.catalogFailed
      if (error.missingApi) {
        message = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
          ? messages.missingLocalApi : messages.missingApi
      }
      retryStatus(message, refreshDirectory)
    }
    return error.retryAfter
  }
  if (!directory || directory.repository !== next.repository || JSON.stringify(directory.releases) !== JSON.stringify(next.releases)) {
    directory = next
    syncOptions(next.releases)
    scenes.updateDirectory(next.releases)
  }
  // Resolve against the current URL; the user may have switched during fetch.
  selectFromUrl()
}

const refreshDirectory = observeGraduationManifest(loadDirectory, document, window)
scenes.restoreLocation()
refreshDirectory()
