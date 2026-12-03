import './graduation-view.js'
import './style.css'
import './graduation.css'
import { graduationLanguage } from './graduation-language.js'
import { graduationReleaseMessages } from './graduation-release-messages.js'
import { createGraduationScenes } from './graduation-scenes.js'
import { createGraduationHouse } from './graduation-house.js'
import { drawPortrait } from './graduation-stage.js'
import { loadPublicClaims } from './public-claims.js'
import { loadGraduationManifest, loadGraduationSnapshot, observeGraduationManifest, resolveGraduationRelease, versionLabel } from './graduation-data.js'
import { isGraduationTag } from './graduation-releases.js'

const messages = graduationReleaseMessages(graduationLanguage)
const get = id => document.getElementById(id)
const portrait = document.querySelector('.portrait')
const selection = document.querySelector('.graduation-selection')
const list = get('list')
const search = get('search')
const release = get('release')
const status = get('status')
const releaseState = get('release-state')
const releaseRetry = get('release-retry')
const releaseLink = get('release-link')
const archiveLink = get('release-archive')
const visualState = get('photo-visual-state')
const visualMessage = get('photo-visual-message')
const download = get('download')
const chooseRelease = new Option(messages.chooseRelease)
chooseRelease.disabled = true
archiveLink.textContent = messages.archive
releaseRetry.textContent = messages.retry
const house = createGraduationHouse(get('open-house'), graduationLanguage)
const scenes = createGraduationScenes(index => selectMember(index, true), () => house.open(), message => {
  setStatus(message, 'error')
}, graduationLanguage)

const assetBase = new URL('./', document.baseURI).href
const brandLogo = document.querySelector('.brand img')
const claimsUrl = new URL('/api/claims', document.baseURI)
let directory
let pending
let atlas
let atlasJob
let claims = new Map()
let renderedLooks
let snapshot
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
  if (atlas) drawPortrait(portrait, atlas.spriteFor(member.login, index))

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

function showReleaseLinks(tag, repository = directory?.repository ?? __SOURCE_REPOSITORY__) {
  const archive = `https://github.com/${repository}/releases`
  archiveLink.href = archive
  releaseLink.hidden = !tag
  if (tag) releaseLink.href = `${archive}/tag/${encodeURIComponent(tag)}`
  else releaseLink.removeAttribute('href')
}

function showReleaseNotes(entry) {
  const { contributors, countedCommits } = snapshot
  get('summary').textContent = `${releaseHeading(entry)} · ${messages.contributions(contributors.length, countedCommits)}`
  const prs = entry.prs || []
  const links = prs.map(({ number, url }) => {
    const link = document.createElement('a')
    link.href = url
    link.textContent = `#${number}`
    return link
  })
  get('release-pr-links').replaceChildren(...links.flatMap(link => [link, ' ']))
  get('release-pr-count').textContent = messages.releasePrs(prs.length)
  get('release-prs').hidden = !prs.length
}

function showRoster(data, entry) {
  const login = snapshot?.contributors[selected]?.login.toLowerCase()
  const sameRelease = snapshot?.tag === data.tag && snapshot?.repository === data.repository
  const scroll = sameRelease ? list.scrollTop : 0
  if (!sameRelease) {
    search.value = ''
    get('release-prs').open = false
  }
  scenes.clear()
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
  selected = Math.max(0, contributors.findIndex(member => member.login.toLowerCase() === login))
  renderRows()
  list.scrollTop = scroll
  search.disabled = contributors.length === 0
  search.parentElement.hidden = !contributors.length
  get('roster-columns').hidden = !contributors.length
  selection.hidden = contributors.length === 0
  if (contributors.length) selectMember(selected)
  get('photo-panel').hidden = false
  setPhotoVisual(contributors.length ? messages.drawing : messages.emptyPhoto, contributors.length ? 'loading' : 'empty')
  get('release-notes').hidden = false
}

function setStatus(message, kind = 'notice', action = null) {
  const returnFocus = document.activeElement === releaseRetry && !action
  releaseState.hidden = !message
  releaseState.dataset.kind = kind
  if (status.textContent !== message) status.textContent = message
  releaseRetry.hidden = !action
  releaseRetry.onclick = action
  if (returnFocus) (release.disabled ? archiveLink : release).focus()
}

function setPhotoVisual(message, kind = 'notice') {
  const ready = !message
  visualState.hidden = ready
  visualState.dataset.kind = kind
  visualMessage.textContent = message
  get('photo-scene').hidden = !ready
  get('scene-tabs').hidden = !ready
  get('scene-caption').hidden = !ready
  download.hidden = !ready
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
  if (!snapshot.contributors.length) return
  const [{ fallback, createClaimedAtlas }, entries] = await Promise.all([loadAtlas(), published])
  if (pending !== job) return
  if (entries) claims = new Map(entries.map(({ login, figure }) => [login.toLowerCase(), figure]))
  // Only rebuild the scene when a member of this release changes their published look.
  const looks = JSON.stringify(snapshot.contributors.map(({ login }) => claims.get(login.toLowerCase())))
  if (atlas && renderedLooks === looks) return
  const next = fallback && await createClaimedAtlas(assetBase, fallback, snapshot.contributors, claims, job.controller.signal)
    .catch(() => null)
  if (pending !== job) return
  atlas = next ?? fallback
  renderedLooks = next ? looks : undefined
  if (atlas) {
    try {
      scenes.show(snapshot, atlas, selected, brandLogo)
    } catch {
      scenes.clear()
      atlas = null
      renderedLooks = undefined
    }
  }
  if (!atlas) {
    setPhotoVisual(messages.cannotDraw, 'error')
    return
  }
  setPhotoVisual('')
  const member = snapshot.contributors[selected]
  if (member) drawPortrait(portrait, atlas.spriteFor(member.login, selected))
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
  scenes.clear()
  house.setRelease(null)
  get('photo-panel').hidden = true
  download.hidden = true
  get('release-notes').hidden = true
}

async function selectFromUrl() {
  const url = new URL(location.href)
  const requested = url.searchParams.get('release')
  const pinned = isGraduationTag(requested) ? requested : null
  if (!directory) {
    showReleaseLinks(pinned)
    if (!chooseRelease.isConnected) release.prepend(chooseRelease)
    chooseRelease.selected = true
    get('summary').textContent = pinned ? `Dify ${versionLabel(pinned)}` : ''
    return
  }
  const entry = resolveGraduationRelease(directory.releases, requested)
  const repository = directory.repository
  if (!entry) {
    pending?.controller.abort()
    pending = null
    if (!chooseRelease.isConnected) release.prepend(chooseRelease)
    chooseRelease.selected = true
    clearPhoto()
    const preparing = directory.complete === false
    showReleaseLinks(preparing ? pinned : null, repository)
    get('summary').textContent = preparing && pinned ? `Dify ${versionLabel(pinned)}` : ''
    const message = preparing ? messages.catalogRetry : requested ? messages.unknownRelease(requested) : messages.noReleases
    setStatus(message, preparing ? 'loading' : 'notice')
    return
  }
  if (requested && requested !== entry.tag) {
    url.searchParams.set('release', entry.tag)
    history.replaceState(null, '', url)
  }
  chooseRelease.remove()
  release.value = requested ? entry.tag : ''
  showReleaseLinks(entry.tag, repository)
  const key = JSON.stringify([repository, entry.tag, entry.base, entry.updatedAt])
  if (pending?.key === key) return
  pending?.controller.abort()
  const job = { key, controller: new AbortController() }
  pending = job
  const claimsSignal = AbortSignal.any([job.controller.signal, AbortSignal.timeout(5000)])
  // Keep already-loaded outfits if the optional public roster is temporarily unavailable.
  const published = loadPublicClaims(claimsUrl, claimsSignal).catch(() => null)
  if (snapshot?.tag !== entry.tag || snapshot.repository !== repository) {
    clearPhoto()
    get('summary').textContent = releaseHeading(entry)
    setStatus(messages.loadingRoster, 'loading')
  }
  try {
    const result = await loadGraduationSnapshot(entry, repository, job.controller.signal, () => {
      if (pending !== job) return
      const tag = versionLabel(entry.tag)
      const message = snapshot ? messages.refreshingPhoto : messages.preparingPhoto
      setStatus(message(tag), 'loading')
    })
    if (pending !== job) return
    if (snapshot && JSON.stringify(snapshot) === JSON.stringify(result.snapshot)) {
      showReleaseNotes(result.entry)
    } else {
      showRoster(result.snapshot, result.entry)
      setStatus('')
    }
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

release.addEventListener('change', () => {
  const url = new URL(location.href)
  if (release.value) url.searchParams.set('release', release.value)
  else url.searchParams.delete('release')
  history.pushState(null, '', url)
  selectFromUrl()
})
window.addEventListener('popstate', selectFromUrl)
search.addEventListener('input', () => { if (snapshot) renderRows() })
list.addEventListener('click', event => {
  const row = event.target.closest('.member')
  if (row) selectMember(Number(row.dataset.index))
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
  if (!directory || JSON.stringify(directory.releases) !== JSON.stringify(next.releases)) syncOptions(next.releases)
  directory = next
  // Resolve against the current URL; the user may have switched during fetch.
  selectFromUrl()
  return next.retryAfter
}

const refreshDirectory = observeGraduationManifest(loadDirectory, document, window)
refreshDirectory()
