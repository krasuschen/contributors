import { createPlaza } from './plaza.js'
import { counts, initial, palettes, partColor, parts, randomFigure } from './figurine.js'
import { createStudio } from './studio.js'
import { icon } from './icons.js'
import { contributionIndex, contributionUrl, contributorNumber, lookup, normalizeLogin } from './github.js'
import { messages } from './locale.js'
import { languagePicker, pageLanguage, rememberLanguage } from './language-picker.js'
import { siteNavigation, updateSiteNavigation } from './site-navigation.js'
import { loadPublicClaims } from './public-claims.js'
import { colorFamilies, partColorFields, pickerGroups } from './options.js'
import { languages, makeShareUrl, readShareUrl, saveFile } from './share.js'
import { createShareDialog } from './share-dialog.js'
import { launchAttribution, launchCampaign, launchTracker } from './launch.js'
import './style.css'
import './site-navigation.css'

const base = import.meta.env.BASE_URL
const absoluteBase = new URL(base, location.href).href
const repository = __SOURCE_REPOSITORY__
const app = document.querySelector('#app')
const pageUrl = new URL(location.href)
const publishReturn = pageUrl.searchParams.get('publish')
const restored = readShareUrl(location.hash)
let language = restored?.language || pageLanguage(pageUrl, 'en')
let shared = publishReturn ? null : restored
const heroTitle = shared ? 'h2' : 'h1'
const studioTitle = shared ? 'h1' : 'h2'
const attribution = launchAttribution(new URL(location.href), shared)
const trackLaunch = import.meta.env.DEV ? () => {} : launchTracker(absoluteBase, attribution)
const difyWebsite = new URL('https://dify.ai/')
difyWebsite.search = new URLSearchParams({ utm_source: 'contributor_plaza', utm_medium: 'referral', utm_campaign: launchCampaign, utm_content: 'footer' })
const logoSource = `${base}brand/dify.svg`
const previewsSource = new URL('models/part-previews.webp', absoluteBase)
const previewColumns = Math.max(...Object.values(counts))
const groups = Object.keys(pickerGroups)
const wordmark = `<img src="${logoSource}" alt="Dify"><span data-text="brand"></span>`
const text = key => `<span data-text="${key}"></span>`
const button = (action, key, image, cls = 'soft') => `<button class="${cls}" data-action="${action}">${image ? icon(image, 17) : ''}${text(key)}</button>`

app.innerHTML = `
  <a class="skip-link" href="#main">${text('skip')}</a>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="./">${wordmark}</a>
      ${siteNavigation({ language, url: pageUrl, current: homeDestination() })}
      ${languagePicker()}
    </div>
  </header>
  <main class="page" id="main" tabindex="-1">
    <section class="hero">
      <div class="intro">
        <${heroTitle} class="hero-title"><span data-text="heroLine1"></span> <em data-text="heroLine2"></em></${heroTitle}>
        <p class="hero-intro" data-text="intro"></p>
        <form id="lookup" novalidate>
          <div class="lookup-labels">
            <label for="handle" data-text="username"></label>
            <a href="https://github.com/${repository}">${icon('github', 16)}<span>${repository}</span></a>
          </div>
          <div class="lookup-controls">
            <div class="handle-field">
              <span aria-hidden="true">@</span>
              <input id="handle" data-placeholder="placeholder" aria-describedby="lookup-help" autocapitalize="none" spellcheck="false" autocomplete="off" enterkeyhint="search" required>
            </div>
            <button class="primary" type="submit" id="lookup-submit" data-text="find"></button>
          </div>
          <p class="lookup-help" id="lookup-help" data-text="lookupHelp"></p>
        </form>
        <div id="lookup-result" aria-live="polite" aria-atomic="true"></div>
        <a class="text-link lookup-support" href="https://discord.gg/8Tpq4AcN9c" data-text="lookupSupport" hidden></a>
        <div class="hero-links">
          <a class="studio-jump" href="#studio">${text('tryStudio')}</a>
          <a class="text-link" href="https://github.com/${repository}/contribute" data-text="firstIssues"></a>
        </div>
      </div>
      <section class="hero-scene" id="plaza" data-label="plaza" tabindex="-1">
        <span id="scene-description" role="img" class="sr-only" data-label="crowdImage" hidden></span>
        <div class="scene-marker">${text('plaza')}</div>
        <p id="scene-status" class="scene-status" hidden></p>
        <div class="scene-caption" id="claim-caption" hidden><strong id="claim-count"></strong></div>
        <div class="featured-label" id="featured-label" hidden>
          <div><span data-text="plazaFocus"></span><strong id="featured-handle"></strong></div>
          <a id="featured-public" target="_blank" rel="noopener noreferrer" data-label="viewPublished" hidden>${icon('link', 19)}</a>
          <a id="featured-profile" target="_blank" rel="noopener noreferrer" data-label="profile" data-title="profile">${icon('github', 19)}</a>
          <button id="clear-feature" type="button" data-label="clearFocus" data-title="clearFocus">${icon('close', 18)}</button>
        </div>
        <p class="scene-failure" data-text="webgl" hidden></p>
      </section>
    </section>
    <section class="studio${shared ? ' shared-view' : ''}" id="studio" data-label="studioTitle" tabindex="-1">
      <div class="section-heading"><${studioTitle} data-text="studioTitle"></${studioTitle}><p data-text="studioIntro"></p></div>
      <div class="studio-grid">
        <div id="preview" class="preview">
          <div class="stage-label">${text('preview')}</div>
          <p class="preview-failure" data-text="webgl" hidden></p>
          <div class="preview-tools">
            <button data-action="left" data-label="left" data-title="left">${icon('left', 18)}</button>
            <span class="drag-hint" data-text="drag"></span><span class="touch-hint" data-text="swipe"></span>
            <button data-action="right" data-label="right" data-title="right">${icon('right', 18)}</button>
          </div>
        </div>
        <div class="shared-story" id="shared-story"${shared ? '' : ' hidden'}>
          <h1 id="shared-title"></h1>
          <div class="shared-record" id="shared-record" aria-live="polite"></div>
          <div class="shared-actions">
            <a class="primary" id="find-own" href="#lookup">${text('findOwn')}${icon('right', 17)}</a>
            <a class="text-link" id="remix-figure" href="#studio" data-text="remixFigure"></a>
            ${button('share-x', 'share', 'brandX')}
          </div>
        </div>
        <div class="workbench">
          <div class="workbench-header"><h3 data-text="build"></h3>${button('shuffle', 'shuffle', 'shuffle')}</div>
          <div class="picker-tabs" id="picker-tabs" role="tablist" data-label="pickerSections"></div>
          <div class="picker-panel" id="picker-panel" role="tabpanel" tabindex="0">
            <div class="part-grid" id="part-grid" role="group" data-label="figureParts"></div>
            <div class="style-box" id="style-box">
              <h4 class="sr-only" id="style-heading"></h4>
              <div class="style-list" id="style-list" role="group" aria-labelledby="style-heading"
                style="--part-previews:url('${previewsSource}');--preview-grid:${previewColumns * 100}% ${parts.length * 100}%"></div>
            </div>
            <div id="palettes" class="palettes"></div>
          </div>
        </div>
      </div>
      <div class="studio-tools">
        <div class="studio-actions">
          <div class="studio-buttons">
            <button class="primary" data-action="join" aria-describedby="join-note">${icon('plus', 17)}<span></span></button>
            ${button('publish', 'publish', 'github')}
            ${button('reset', 'reset', 'undo')}
          </div>
          <div class="join-feedback">
            <p id="join-note" aria-live="polite"></p>
            <button class="text-button" data-action="locate" data-text="seeFigure" hidden></button>
          </div>
        </div>
        <div class="export-box">
          <div>
            <h4 data-text="shareTitle"></h4>
            <div class="exports">
              ${button('share-x', 'share', 'brandX')}
              ${button('copy', 'copy', 'link')}
              <a class="soft" id="published-link" data-text="viewPublished" hidden></a>
            </div>
          </div>
          <div>
            <h4 data-text="downloadTitle"></h4>
            <div class="exports">
              ${button('png', 'png', 'download')}
              ${button('stl', 'stl', 'download')}
            </div>
            <p class="export-help" data-text="exportHelp"></p>
          </div>
          <p id="studio-status" aria-live="polite"></p>
        </div>
      </div>
    </section>
    <section class="roster" id="roster">
      <div class="section-heading"><h2 data-text="roster"></h2><p id="roster-intro" data-text="rosterIntro" hidden></p></div>
      <div id="roster-entries"></div>
    </section>
  </main>
  <footer>
    <a class="brand" href="./">${wordmark}</a>
    <div class="footer-links">
      <a href="https://github.com/langgenius/contributors" data-text="projectSource"></a>
      <a href="${difyWebsite}" data-text="website"></a>
      <a href="https://github.com/${repository}">${repository}</a>
    </div>
  </footer>
  <dialog id="share-dialog" class="share-dialog" aria-labelledby="share-heading">
    <div class="share-dialog-heading">
      <h2 id="share-heading" data-text="share"></h2>
      <form method="dialog"><button class="soft share-close" data-label="shareClose" autofocus>${icon('close')}</button></form>
    </div>
    <img id="share-figure-image" width="1200" height="630" data-label="shareImage" alt="" hidden>
    <p id="share-caption" class="share-caption"></p>
    <p id="share-attach-help" class="share-help" data-text="shareAttach" hidden></p>
    <div class="share-actions">
      <a class="primary" id="share-composer" target="_blank" rel="noopener noreferrer" hidden>${icon('brandX', 16)}${text('shareOpen')}</a>
      <button type="button" class="soft" id="share-download" hidden>${icon('download', 17)}${text('shareDownload')}</button>
      <button type="button" class="soft" id="share-native" data-text="shareNative" hidden></button>
    </div>
    <p id="share-form-status" class="share-help" role="status"></p>
  </dialog>`

const form = document.querySelector('#lookup')
const handle = document.querySelector('#handle')
const lookupSubmit = document.querySelector('#lookup-submit')
const result = document.querySelector('#lookup-result')
const lookupSupport = document.querySelector('.lookup-support')
const studio = document.querySelector('#studio')
const plaza = document.querySelector('#plaza')
const roster = document.querySelector('#roster')
const sectionAnchors = new Map([['#studio', studio], ['#plaza', plaza], ['#hero-scene', plaza], ['#roster', roster]])
const sharedStory = document.querySelector('#shared-story')
const sharedTitle = document.querySelector('#shared-title')
const sharedRecord = document.querySelector('#shared-record')
const pickerTabs = document.querySelector('#picker-tabs')
const pickerPanel = document.querySelector('#picker-panel')
const partGrid = document.querySelector('#part-grid')
const styleBox = document.querySelector('#style-box')
const styleList = document.querySelector('#style-list')
const paletteNode = document.querySelector('#palettes')
const studioStatus = document.querySelector('#studio-status')
const joinLabel = document.querySelector('[data-action="join"] span')
const joinNote = document.querySelector('#join-note')
const locateButton = document.querySelector('[data-action="locate"]')
const rosterNode = document.querySelector('#roster-entries')
const languageField = document.querySelector('#language')
const siteNav = document.querySelector('[data-site-nav]')
const shareDialog = document.querySelector('#share-dialog')
const openShare = createShareDialog(shareDialog, language => trackLaunch('xIntent', language))
const publishedLink = document.querySelector('#published-link')
const featureLabel = document.querySelector('#featured-label')
const featuredPublic = document.querySelector('#featured-public')
const clearFeature = document.querySelector('#clear-feature')
const sceneDescription = document.querySelector('#scene-description')
const sceneStatus = document.querySelector('#scene-status')
const sceneFailure = document.querySelector('.scene-failure')
const claimCaption = document.querySelector('#claim-caption')
const claimCount = document.querySelector('#claim-count')
let strings = messages[language]
let contribution
let viewingShare = Boolean(shared)
let sharedContribution
let sharedStatus = shared?.login ? 'looking' : undefined
let figure = restored?.figure || { ...initial }
let activeGroup = 'head'
const activeParts = Object.fromEntries(groups.map(group => [group, pickerGroups[group].parts[0]]))
let temporary
let featuredLogin
let spotlightReturn
let publicEntries = []
let rosterStatus = 'rosterLoading'
let lookupState
let studioState
let generation
let snapshot
let preview
let updatePlaza
let publication

function contributionMetadata(record) {
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(record.date))
  const ref = record.kind === 'commit' ? record.ref.slice(0, 7) : `#${record.ref}`
  return { date, ref }
}

function contributionDetails(record) {
  const { date, ref } = contributionMetadata(record)
  const meta = Object.assign(document.createElement('p'), { className: 'result-meta' })
  const time = Object.assign(document.createElement('time'), { dateTime: record.date, textContent: date })
  meta.append(`${strings[record.kind]} ${ref} · `, time)
  const link = Object.assign(document.createElement('a'), {
    className: 'result-link',
    href: contributionUrl(repository, record),
    textContent: record.title,
    target: '_blank',
    rel: 'noopener noreferrer'
  })
  return [meta, link]
}

function pngDetails(record) {
  if (!record) return
  const { date, ref } = contributionMetadata(record)
  const kind = record.kind === 'pull' ? 'PR' : strings[record.kind]
  return {
    badge: record.number ? { label: strings.contributorLabel, number: new Intl.NumberFormat(language).format(record.number) } : undefined,
    caption: { handle: `@${record.login}`, detail: `${kind} ${ref} · ${date}` }
  }
}

function renderResult() {
  result.replaceChildren()
  document.querySelector('.studio-jump').hidden = Boolean(contribution)
  result.classList.toggle('has-contribution', Boolean(contribution))
  const busy = lookupState?.[0] === 'looking'
  form.setAttribute('aria-busy', String(busy))
  lookupSubmit.disabled = busy
  lookupSubmit.textContent = busy ? strings.searching : strings.find
  const invalid = lookupState?.[0] === 'badLogin'
  handle.setAttribute('aria-invalid', String(invalid))
  result.classList.toggle('has-error', invalid)
  lookupSupport.hidden = !['notIndexed', 'noContribution', 'notfound', 'indexUnavailable', 'github'].includes(lookupState?.[0])
  if (!contribution) {
    if (lookupState) {
      const [key, arg] = lookupState
      result.textContent = arg ? strings[key](arg) : strings[key]
    }
    return
  }
  const identity = Object.assign(document.createElement('p'), {
    className: 'result-identity',
    textContent: `${strings.first} · @${contribution.login}`
  })
  const next = Object.assign(document.createElement('a'), { className: 'soft next-step', href: '#studio', textContent: strings.start })
  result.append(identity, ...contributionDetails(contribution), next)
}

function renderSharedStory() {
  if (!viewingShare) return
  sharedTitle.textContent = shared.login ? strings.sharedBy(shared.login) : strings.sharedFigure
  sharedRecord.replaceChildren()
  if (sharedContribution) {
    const label = Object.assign(document.createElement('p'), { className: 'result-identity', textContent: strings.first })
    sharedRecord.append(label, ...contributionDetails(sharedContribution))
  } else if (sharedStatus) {
    sharedRecord.textContent = strings[sharedStatus]
  }
}

function renderJoin() {
  const added = contribution && temporary?.login === contribution.login
  joinLabel.textContent = strings[added ? 'updateFigure' : contribution ? 'join' : 'lookupButton']
  joinNote.textContent = strings[added ? 'joined' : contribution ? 'visitNote' : 'joinHint']
  locateButton.hidden = !added
}

function status(key) {
  studioState = key
  studioStatus.textContent = key ? strings[key] : ''
}

function draftLink() {
  return makeShareUrl(location.href, figure, viewingShare ? shared.login : contribution?.login, language)
}

function figureKey(url = draftLink()) {
  return new URLSearchParams(url.hash.slice(1)).get('figure')
}

function publishedUrl() {
  if (publication?.figure === figureKey()) {
    const url = new URL(publication.url)
    if (language === 'en') url.searchParams.delete('lang')
    else url.searchParams.set('lang', language)
    return url
  }
}

function figureLink() {
  return publishedUrl() || draftLink()
}

function syncShare() {
  const url = publishedUrl()
  publishedLink.hidden = !url
  if (url) publishedLink.href = url.href
}

function shareToX() {
  const published = !viewingShare && publishedUrl()
  const record = viewingShare ? sharedContribution : contribution
  const login = published ? publication.login : viewingShare ? shared.login : record?.login
  const caption = viewingShare ? strings.shareFigureText(login) : strings.shareText(login)
  const details = pngDetails(record)
  const savedImage = published ? publication.image : null
  return openShare({
    url: published || draftLink(), published, caption, language, strings,
    name: `dify-${login || 'figure'}.jpg`,
    async image() {
      if (savedImage) return savedImage
      await assetsReady
      return preview.png({ ...details, social: true })
    }
  })
}

async function publishFigure() {
  const selection = draftLink()
  const selected = figureKey(selection)
  const session = new URL('api/github/session', absoluteBase)
  const { available, member } = await (await fetch(session, { signal: AbortSignal.timeout(10000) })).json()
  if (!available) return status('publishingUnavailable')
  if (!member) {
    const signIn = new URL('api/github/start', absoluteBase)
    signIn.searchParams.set('draft', selection.hash)
    location.assign(signIn)
    return
  }
  const index = await loadSnapshot()
  if (!index?.complete) return status('indexUnavailable')
  const record = await lookup(member.login, repository, { index })
  if (!record) return status('publishIneligible')
  await assetsReady
  if (selected !== figureKey()) return status('publishChanged')
  const image = await preview.png({ ...pngDetails({ ...record, number: contributorNumber(index, record.login) }), social: true })
  const target = new URL('api/profiles', absoluteBase)
  target.searchParams.set('draft', selection.hash)
  const result = await fetch(target, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: image, signal: AbortSignal.timeout(20000) })
  const payload = await result.json()
  if (!result.ok) return status(Object.hasOwn(strings, payload.error) ? payload.error : 'publishError')
  publication = { url: payload.url, image, login: member.login, figure: selected }
  syncShare()
  status('publishDone')
  void loadRoster()
}

function loadSnapshot() {
  snapshot ??= fetch(`${base}data/contributions.json`, { signal: AbortSignal.timeout(15_000) })
    .then(response => response.ok ? response.json() : null)
    .then(data => contributionIndex(data, repository))
    .catch(() => null)
    .then(index => {
      if (!index?.complete) snapshot = undefined
      return index
    })
  return snapshot
}

async function loadSharedStory(selection) {
  const index = await loadSnapshot()
  const record = index?.complete ? await lookup(selection.login, repository, { index }) : null
  if (shared !== selection || !viewingShare) return
  sharedContribution = record && { ...record, number: contributorNumber(index, record.login) }
  sharedStatus = index?.complete ? 'sharedMissing' : 'indexUnavailable'
  renderSharedStory()
}

async function findContribution(login) {
  generation?.abort()
  generation = new AbortController()
  const request = generation
  contribution = null
  lookupState = login ? ['looking'] : ['badLogin']
  renderResult()
  renderJoin()
  syncShare()
  if (!login) return
  trackLaunch('lookup', language)
  try {
    const index = await loadSnapshot()
    if (request.signal.aborted) return
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(20_000)])
    const found = await lookup(login, repository, { index, signal, allowLive: import.meta.env.DEV })
    if (request.signal.aborted) return
    contribution = found && { ...found, number: contributorNumber(index, found.login) }
    if (found) trackLaunch('found', language)
    lookupState = found ? null : [index?.complete ? 'notIndexed' : 'noContribution', login]
  } catch (error) {
    if (request.signal.aborted) return
    lookupState = [['notfound', 'limit', 'indexUnavailable'].includes(error.message) ? error.message : 'github']
  } finally {
    if (!request.signal.aborted) {
      renderResult()
      renderJoin()
      syncShare()
    }
  }
}

form.addEventListener('submit', event => {
  event.preventDefault()
  findContribution(normalizeLogin(handle.value))
})
handle.addEventListener('input', () => {
  if (lookupState?.[0] === 'badLogin') {
    lookupState = undefined
    renderResult()
  }
})

try {
  updatePlaza = createPlaza(plaza)
} catch {
  updatePlaza = undefined
}
try {
  preview = createStudio(document.querySelector('#preview'), logoSource)
} catch {
  document.querySelector('.preview-failure').hidden = false
  document.querySelector('[data-action="png"]').disabled = true
}

function paintEditor() {
  pickerTabs.innerHTML = groups.map(key => {
    const selected = key === activeGroup
    return `<button class="picker-tab" id="picker-${key}" data-group="${key}" role="tab"
      aria-selected="${selected}" aria-controls="picker-panel" tabindex="${selected ? 0 : -1}">
      ${icon(pickerGroups[key].icon, 18)}<span>${strings.pickerGroups[key]}</span>
    </button>`
  }).join('')
  pickerPanel.setAttribute('aria-labelledby', `picker-${activeGroup}`)

  const group = pickerGroups[activeGroup]
  const part = activeParts[activeGroup]
  partGrid.dataset.category = activeGroup
  partGrid.hidden = group.parts.length === 1
  partGrid.innerHTML = group.parts.map(key => `
    <button data-part="${key}" class="part" aria-pressed="${key === part}">
      ${icon(key, 18)}<span>${strings.partLabels[key] || strings.paletteLabels[key]}</span>
    </button>`).join('')

  styleBox.hidden = part === 'skin'
  if (!styleBox.hidden) {
    styleList.dataset.count = counts[part]
    document.querySelector('#style-heading').textContent = strings.stylesHeading(strings.partLabels[part])
    const row = parts.indexOf(part) * 100 / (parts.length - 1)
    styleList.innerHTML = strings.styles[part].map((name, index) => `
      <button class="style-option" data-style="${index}">
        <span class="style-art" aria-hidden="true">
          <span class="style-thumb" style="--preview-x:${index * 100 / (previewColumns - 1)}%;--preview-y:${row}%"></span>
          <span class="style-check">${icon('check', 12)}</span>
        </span>
        <span class="style-name">${name}</span>
      </button>`).join('')
  }

  const palette = partColorFields[part]
  const family = colorFamilies[palette]
  const defaultLabel = strings.colorDefaults[part === 'arms' ? 'outfit' : family === 'skin' ? 'skin' : 'style']
  const names = family ? [defaultLabel, ...strings.colors[family]] : strings.colors[palette]
  paletteNode.innerHTML = `
    <div class="palette-heading">
      <h4 id="palette-label">${strings.paletteLabels[palette]}</h4>
      <span id="selected-color"></span>
    </div>
    <div class="swatches" role="group" aria-labelledby="palette-label">
      ${palettes[palette].map((color, index) => `<button class="swatch" data-palette="${palette}" data-color="${index}"
        style="--swatch:${color || partColor(figure, part, index)}" title="${names[index]}" aria-label="${names[index]}"></button>`).join('')}
    </div>`
  syncEditorSelection()
}

function syncEditorSelection() {
  const part = activeParts[activeGroup]
  if (!styleBox.hidden) {
    for (const choice of styleList.children) choice.setAttribute('aria-pressed', String(Number(choice.dataset.style) === figure[part]))
  }
  paletteNode.hidden = part === 'extras' && !figure.extras
  if (paletteNode.hidden) return
  const palette = partColorFields[part]
  const selected = figure[palette]
  for (const swatch of paletteNode.querySelectorAll('.swatch')) {
    const index = Number(swatch.dataset.color)
    if (index === 0 && colorFamilies[palette]) swatch.style.setProperty('--swatch', partColor(figure, part, index))
    swatch.setAttribute('aria-pressed', String(index === selected))
    if (index === selected) paletteNode.querySelector('#selected-color').textContent = swatch.title
  }
}

function selectGroup(group) {
  activeGroup = group
  paintEditor()
  pickerTabs.querySelector(`[data-group="${group}"]`).focus({ preventScroll: true })
}

pickerTabs.addEventListener('keydown', event => {
  const index = groups.indexOf(event.target.dataset.group)
  if (index === -1) return
  const target = {
    ArrowLeft: (index + groups.length - 1) % groups.length,
    ArrowRight: (index + 1) % groups.length,
    Home: 0,
    End: groups.length - 1
  }[event.key]
  if (target === undefined) return
  event.preventDefault()
  selectGroup(groups[target])
})

function setFigure(next) {
  figure = next
  preview?.setFigure(figure)
  syncEditorSelection()
  syncShare()
}

function rosterEntries() {
  if (!temporary) return publicEntries
  return [temporary, ...publicEntries.filter(entry => entry.login.toLowerCase() !== temporary.login.toLowerCase())]
}

function focusFigure(login, returnFocus) {
  const entries = rosterEntries()
  const focused = login ? entries.find(entry => entry.login.toLowerCase() === login.toLowerCase()) : null
  if (featuredLogin !== focused?.login) spotlightReturn = undefined
  featuredLogin = focused?.login
  featureLabel.hidden = !focused
  if (focused) {
    document.querySelector('#featured-handle').textContent = `@${focused.login}`
    document.querySelector('#featured-profile').href = `https://github.com/${focused.login}`
    featuredPublic.hidden = !focused.url
    if (focused.url) featuredPublic.href = focused.url
  }
  refreshRoster(entries)
  updatePlaza?.(entries, featuredLogin)
  if (returnFocus && focused) {
    spotlightReturn = returnFocus
    plaza.scrollIntoView({ block: 'center' })
    clearFeature.focus({ preventScroll: true })
  }
}

clearFeature.addEventListener('click', () => {
  const restoreFocus = spotlightReturn
  focusFigure(null)
  const returnTarget = restoreFocus?.() || document.querySelector('.studio-jump:not([hidden]), .next-step')
  returnTarget?.focus()
})

function refreshRoster(entries = rosterEntries()) {
  rosterNode.replaceChildren()
  document.querySelector('#roster-intro').hidden = !entries.length
  const notice = rosterStatus || (!publicEntries.length ? 'emptyRoster' : '')
  if (notice) {
    rosterNode.append(Object.assign(document.createElement('p'), { className: 'roster-notice', textContent: strings[notice] }))
  }
  for (const entry of entries) {
    const item = Object.assign(document.createElement('button'), { type: 'button', className: 'roster-figure' })
    item.dataset.login = entry.login
    item.setAttribute('aria-pressed', String(entry.login === featuredLogin))
    item.append(
      Object.assign(document.createElement('strong'), { textContent: `@${entry.login}` }),
      Object.assign(document.createElement('span'), { textContent: strings[entry === temporary ? 'thisVisit' : 'published'] })
    )
    item.addEventListener('click', () => focusFigure(entry.login, () => rosterNode.querySelector(`[data-login="${CSS.escape(entry.login)}"]`)))
    rosterNode.append(item)
  }
  sceneDescription.hidden = !entries.length
  sceneStatus.hidden = Boolean(entries.length)
  sceneFailure.hidden = !entries.length || Boolean(updatePlaza)
  sceneStatus.textContent = notice ? strings[notice] : ''
  claimCaption.hidden = !publicEntries.length
  claimCount.textContent = publicEntries.length ? strings.claims(publicEntries.length) : ''
}

function homeDestination() {
  return location.hash === '#studio' || readShareUrl(location.hash) ? 'studio' : 'plaza'
}

function syncNavigation() {
  updateSiteNavigation(siteNav, { language, url: new URL(location.href), current: homeDestination() })
}

function applyLanguage(next) {
  if (!languages.includes(next)) return
  language = next
  strings = messages[language]
  document.documentElement.lang = language
  document.title = `Dify · ${strings.brand}`
  languageField.value = language
  for (const link of document.querySelectorAll('a.brand')) link.href = `${base}?lang=${language}`
  syncNavigation()
  document.querySelectorAll('[data-text]').forEach(node => { node.textContent = strings[node.dataset.text] })
  document.querySelectorAll('[data-label]').forEach(node => node.setAttribute('aria-label', strings[node.dataset.label]))
  document.querySelectorAll('[data-title]').forEach(node => { node.title = strings[node.dataset.title] })
  document.querySelectorAll('[data-placeholder]').forEach(node => { node.placeholder = strings[node.dataset.placeholder] })
  paintEditor()
  renderResult()
  renderSharedStory()
  renderJoin()
  refreshRoster()
  status(studioState)
  syncShare()
}

function showSharedFigure(selection) {
  shared = selection
  viewingShare = true
  sharedContribution = null
  sharedStatus = selection.login ? 'looking' : undefined
  sharedStory.hidden = false
  studio.classList.add('shared-view')
  document.querySelector('.hero').before(studio)
  applyLanguage(selection.language)
  setFigure(selection.figure)
  preview?.reset()
  if (selection.login) void loadSharedStory(selection)
}

function showEditor(keepFigure) {
  if (!viewingShare) return
  viewingShare = false
  sharedStory.hidden = true
  studio.classList.remove('shared-view')
  roster.before(studio)
  preview?.reset()
  if (!keepFigure) setFigure({ ...initial })
}

function scrollToSection(behavior = 'auto') {
  sectionAnchors.get(location.hash)?.scrollIntoView({ block: 'start', behavior })
}

window.addEventListener('hashchange', () => {
  syncNavigation()
  if (shareDialog.open) shareDialog.close()
  const selection = readShareUrl(location.hash)
  if (selection) {
    showSharedFigure(selection)
    studio.scrollIntoView({ behavior: 'instant' })
    return
  }
  if (location.hash === '#studio') showEditor(history.state?.remix === true)
  scrollToSection()
})

function downloadSTL(model) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./print-worker.js', import.meta.url), { type: 'module' })
    const finish = () => {
      clearTimeout(timer)
      worker.terminate()
    }
    const timer = setTimeout(() => {
      finish()
      reject(new Error('STL export timed out'))
    }, 30_000)
    worker.onmessage = ({ data }) => {
      finish()
      if (data) resolve(new Blob([data], { type: 'model/stl' }))
      else reject(new Error('STL export failed'))
    }
    worker.onerror = error => {
      finish()
      reject(error)
    }
    worker.postMessage({ figure: model, base: absoluteBase })
  })
}

languageField.addEventListener('change', () => {
  applyLanguage(languageField.value)
  rememberLanguage(language)
  const url = new URL(location.href)
  if (url.searchParams.has('lang') && !viewingShare) {
    url.searchParams.set('lang', language)
    history.replaceState(history.state, '', url)
  }
})
document.querySelector('#find-own').addEventListener('click', event => {
  event.preventDefault()
  form.scrollIntoView({ block: 'center' })
  handle.focus({ preventScroll: true })
})
app.addEventListener('click', event => {
  const editorLink = event.target.closest('a[href="#studio"]')
  if (!viewingShare || !editorLink || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  const remix = editorLink.id === 'remix-figure'
  history.pushState({ remix }, '', '#studio')
  syncNavigation()
  showEditor(remix)
  studio.focus({ preventScroll: true })
  scrollToSection()
})

studio.addEventListener('click', async event => {
  const clicked = event.target.closest('button')
  if (!clicked) return
  const { group, part, style, palette, color, action } = clicked.dataset
  if (group) {
    selectGroup(group)
    return
  }
  if (part) {
    activeParts[activeGroup] = part
    paintEditor()
    partGrid.querySelector(`[data-part="${part}"]`).focus({ preventScroll: true })
  }
  if (style !== undefined) {
    setFigure({ ...figure, [activeParts[activeGroup]]: Number(style) })
  }
  if (palette) {
    setFigure({ ...figure, [palette]: Number(color) })
  }
  if (action === 'left') preview?.rotate(-Math.PI / 6)
  if (action === 'right') preview?.rotate(Math.PI / 6)
  if (action === 'shuffle') setFigure(randomFigure())
  if (action === 'reset') {
    setFigure({ ...initial })
    preview?.reset()
  }
  if (action === 'join') {
    if (!contribution) {
      if (lookupState?.[0] !== 'looking') {
        lookupState = ['lookupToJoin']
        renderResult()
      }
      handle.focus()
      return
    }
    temporary = { login: contribution.login, figure: { ...figure } }
    focusFigure(contribution.login)
    renderJoin()
  }
  if (action === 'locate') focusFigure(temporary?.login, () => locateButton)
  if (action === 'share-x') await shareToX()
  if (action === 'publish') {
    clicked.disabled = true
    try {
      status('publishing')
      await publishFigure()
    } catch {
      status('publishError')
    } finally {
      clicked.disabled = false
    }
  }
  if (action === 'copy') {
    const url = figureLink().toString()
    const hasContribution = Boolean(contribution)
    try {
      await navigator.clipboard.writeText(url)
      if (hasContribution) trackLaunch('completed', language)
      status('copied')
    } catch {
      window.prompt(strings.copyFailed, url)
    }
  }
  if (action === 'png' || action === 'stl') {
    const contributor = contribution
    const name = `dify-${contributor?.login || 'figure'}${action === 'stl' ? '-80mm' : ''}.${action}`
    clicked.disabled = true
    status(action === 'stl' ? 'exporting' : 'savingPng')
    try {
      const pngStatus = contributor?.number ? 'savedPng' : contributor ? 'savedPngIndex' : 'savedPngLookup'
      const file = action === 'stl' ? await downloadSTL(figure) : await preview.png(pngDetails(contributor))
      saveFile(file, name)
      if (contributor) trackLaunch('completed', language)
      status(action === 'stl' ? 'exported' : pngStatus)
    } catch {
      status('exportError')
    } finally {
      clicked.disabled = false
    }
  }
})

if (shared) showSharedFigure(shared)
else {
  applyLanguage(language)
  setFigure(figure)
  if (publishReturn) {
    history.replaceState(null, '', '#studio')
    syncNavigation()
    status(publishReturn === 'ready' ? 'publishConfirm' : 'signInError')
    const publishButton = document.querySelector('[data-action="publish"]')
    publishButton.focus()
    window.addEventListener('load', () => {
      requestAnimationFrame(() => {
        if (location.hash === '#studio' && [studio, document.body].includes(document.activeElement)) {
          publishButton.focus()
        }
      })
    }, { once: true })
  } else if (sectionAnchors.has(location.hash)) {
    requestAnimationFrame(() => scrollToSection('instant'))
  }
}
if (attribution.source !== 'direct' || attribution.campaign) trackLaunch('view', language)

async function loadRoster() {
  try {
    publicEntries = await loadPublicClaims(new URL('api/claims', absoluteBase))
    rosterStatus = ''
    focusFigure(featuredLogin)
  } catch {
    rosterStatus = 'rosterUnavailable'
    refreshRoster()
  }
}

loadRoster()

const assetsReady = import('./meshy.js').then(module => module.loadParts(base)).then(count => {
  if (count) {
    preview?.setFigure(figure)
    updatePlaza?.(rosterEntries(), featuredLogin)
  }
}).catch(() => {})

if (viewingShare && pageUrl.searchParams.get('share') === 'x') {
  pageUrl.searchParams.delete('share')
  history.replaceState(history.state, '', pageUrl)
  void shareToX()
}
