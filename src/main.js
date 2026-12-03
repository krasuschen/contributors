import { partColor } from './figure-colors.js'
import { counts, initial, palettes, parts, randomFigure } from './selection.js'
import { icon } from './icons.js'
import { contributionIndex, contributionUrl, contributorNumber, lookup, normalizeLogin } from './github.js'
import { messages } from './locale.js'
import { languagePicker, pageLanguage, rememberLanguage } from './language-picker.js'
import { siteNavigation, updateSiteNavigation } from './site-navigation.js'
import { bindSiteNavigation } from './site-navigation-controls.js'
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
const draftParams = new URLSearchParams(location.hash.slice(1))
const invalidDraft = !restored && !publishReturn && draftParams.has('figure')
const draftLanguage = draftParams.get('lang')
let language = restored?.language || (invalidDraft && languages.includes(draftLanguage) ? draftLanguage : pageLanguage(pageUrl, 'en'))
let shared = publishReturn ? null : restored
const heroTitle = shared ? 'h2' : 'h1'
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
const button = (action, key, image, cls = 'soft') => `<button type="button" class="${cls}" data-action="${action}">${image ? icon(image, 17) : ''}${text(key)}</button>`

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
        <p class="draft-warning" role="status" data-text="draftUnavailable"${invalidDraft ? '' : ' hidden'}></p>
        <section class="lookup-section" aria-labelledby="lookup-heading">
          <div class="lookup-context">${icon('github', 20)}<h2 id="lookup-heading" data-text="first"></h2></div>
          <div class="lookup-body">
            <form id="lookup" novalidate>
              <label class="sr-only" for="handle" data-text="username"></label>
              <div class="lookup-controls">
                <div class="handle-field">
                  <span aria-hidden="true">@</span>
                  <input id="handle" data-placeholder="placeholder" aria-describedby="lookup-help" autocapitalize="none" spellcheck="false" autocomplete="off" enterkeyhint="search" required>
                </div>
                <button class="primary" type="submit" id="lookup-submit" data-text="find"></button>
              </div>
              <p class="lookup-help" id="lookup-help"><a href="https://github.com/${repository}">${repository}</a> · ${text('lookupHelp')}</p>
            </form>
            <div id="lookup-result" aria-live="polite" aria-atomic="true"></div>
            <a class="text-link lookup-support" href="https://discord.gg/8Tpq4AcN9c" data-text="lookupSupport" hidden></a>
          </div>
        </section>
        <div class="hero-links">
          <a class="primary studio-jump" href="#studio">${text('tryStudio')}${icon('right', 18)}</a>
          <a class="text-link" href="#plaza">${text('explorePlaza')}</a>
        </div>
      </div>
      <div class="hero-art"><img src="${base}brand/studio-hero.webp" srcset="${base}brand/studio-hero-640.webp 640w, ${base}brand/studio-hero.webp 1120w" sizes="(max-width: 780px) calc(100vw - 32px), (max-width: 1392px) 48vw, 640px" alt="" fetchpriority="high" width="1120" height="900"></div>
    </section>
    <section class="studio${shared ? ' shared-view' : ''}" id="studio" data-label="studioTitle" tabindex="-1">
      <div class="section-heading"><h2 data-text="studioTitle"></h2></div>
      <div class="studio-grid">
        <div class="studio-stage">
          <div id="preview" class="preview" role="group" data-label="preview">
            <p id="preview-loading" class="preview-message" role="status" data-text="previewLoading" hidden></p>
            <p class="preview-failure" data-text="webgl" hidden></p>
            <div class="preview-tools">
              <button type="button" data-action="left" data-label="left" data-title="left">${icon('left', 18)}</button>
              <span class="drag-hint" data-text="drag"></span><span class="touch-hint" data-text="swipe"></span>
              <button type="button" data-action="right" data-label="right" data-title="right">${icon('right', 18)}</button>
            </div>
          </div>
          <div class="stage-actions">
            ${button('share-x', 'share', 'brandX', 'primary')}
            ${button('copy', 'copy', 'link')}
            <details class="download-options">
              <summary class="soft">${icon('download', 17)}${text('downloadTitle')}</summary>
              <div class="download-panel">
                ${button('png', 'png')}
                ${button('stl', 'stl')}
                <p class="export-help" data-text="exportHelp"></p>
              </div>
            </details>
          </div>
          <p id="export-status" role="status"></p>
        </div>
        <div class="shared-story" id="shared-story"${shared ? '' : ' hidden'}>
          <h1 id="shared-title"></h1>
          <div class="shared-record" id="shared-record" aria-live="polite"></div>
          <div class="shared-actions">
            <a class="primary" id="find-own" href="#lookup">${text('findOwn')}${icon('right', 17)}</a>
            <a class="soft" id="remix-figure" href="#studio" data-text="remixFigure"></a>
          </div>
          <div class="shared-sharing">
            ${button('share-x', 'share', 'brandX')}
            ${button('copy', 'copy', 'link')}
          </div>
          <p id="shared-feedback" role="status" hidden></p>
        </div>
        <div class="workbench">
          <div class="workbench-header">
            <h3 data-text="build"></h3>
            <div class="edit-actions">${button('shuffle', 'shuffle', 'shuffle')}${button('reset', 'reset', 'undo')}</div>
          </div>
          <div class="picker-tabs" id="picker-tabs" role="tablist" data-label="pickerSections"></div>
          <div class="picker-panel" id="picker-panel" role="tabpanel" tabindex="0">
            <div class="part-grid" id="part-grid" role="group" data-label="figureParts"></div>
            <div class="style-box" id="style-box">
              <h4 id="style-heading"></h4>
              <div class="style-list" id="style-list" role="group" aria-labelledby="style-heading"
                style="--preview-grid:${previewColumns * 100}% ${parts.length * 100}%"></div>
            </div>
            <div id="palettes" class="palettes"></div>
          </div>
          <div class="studio-tools">
            <div class="studio-buttons">
              ${button('publish', 'publish', 'github', 'primary')}
              <button type="button" class="soft" data-action="join" aria-describedby="join-note">${icon('plus', 17)}<span></span></button>
            </div>
            <div class="join-feedback">
              <p id="join-note" aria-live="polite"></p>
              <button type="button" class="text-button" data-action="locate" data-text="seeFigure" hidden></button>
            </div>
            <p id="studio-status" aria-live="polite"></p>
            <a class="text-link" id="published-link" data-text="viewPublished" hidden></a>
          </div>
        </div>
      </div>
    </section>
    <section class="plaza" id="plaza" aria-labelledby="plaza-heading" tabindex="-1">
      <div class="section-heading">
        <div><h2 id="plaza-heading" data-text="plaza"></h2><p data-text="plazaIntro"></p></div>
        <strong id="claim-caption" class="scene-caption" hidden><span id="claim-count"></span></strong>
      </div>
      <div class="plaza-grid">
        <div class="hero-scene" id="hero-scene">
          <span id="scene-description" role="img" class="sr-only" data-label="crowdImage" hidden></span>
          <div class="scene-topbar" id="scene-topbar" hidden>
            <span id="formation-badge" class="formation-badge"></span>
            <span id="snake-caption-hint" class="snake-caption-hint"></span>
          </div>
          <div class="scene-notice" id="scene-notice" hidden>
            <p id="scene-status" role="status"></p>
            <a id="scene-start" class="soft" href="#studio" data-text="tryStudio" hidden></a>
            <button id="scene-retry" class="soft" type="button" data-text="retryRoster" hidden></button>
          </div>
          <div class="featured-label" id="featured-label" tabindex="-1" aria-labelledby="featured-handle" hidden>
            <div><span id="featured-role" data-text="plazaFocus"></span><strong id="featured-handle" aria-live="polite"></strong></div>
            <button id="snake-start-btn" type="button" class="snake-chip" data-text="snakeStart"></button>
            <a id="featured-public" target="_blank" rel="noopener noreferrer" data-title="viewPublished" hidden>${icon('link', 18)}${text('viewPublished')}</a>
            <a id="featured-profile" target="_blank" rel="noopener noreferrer" data-label="profile" data-title="profile">${icon('github', 18)}</a>
            <button id="clear-feature" type="button" data-label="clearFocus" data-title="clearFocus">${icon('close', 18)}</button>
          </div>
          <div class="snake-hud" id="snake-hud" hidden>
            <div class="snake-stats">
              <span><em data-text="snakeTime"></em> <strong id="snake-time">0.0s</strong></span>
              <span><em data-text="snakeTeam"></em> <strong id="snake-length">1</strong></span>
              <span id="snake-roam-badge" class="snake-roam-badge" data-text="snakeRoaming" hidden></span>
            </div>
            <div class="snake-hud-actions">
              <span id="snake-feed" class="snake-feed" aria-live="polite"></span>
              <button id="snake-reset-btn" type="button" class="snake-chip" data-text="snakeReset"></button>
            </div>
          </div>
          <div class="snake-pad" id="snake-pad" hidden>
            <button type="button" data-dir="up" aria-label="Up">▲</button>
            <div class="snake-pad-row">
              <button type="button" data-dir="left" aria-label="Left">◀</button>
              <button type="button" data-dir="down" aria-label="Down">▼</button>
              <button type="button" data-dir="right" aria-label="Right">▶</button>
            </div>
          </div>
          <div class="snake-gameover" id="snake-gameover" hidden>
            <p id="snake-over-reason" class="snake-over-reason"></p>
            <p id="snake-victory-teaser" class="snake-victory-teaser" data-text="snakeVictoryTeaser" hidden></p>
            <div class="snake-over-metrics">
              <div><span data-text="snakeTime"></span><strong id="snake-over-time">0.0s</strong></div>
              <div><span data-text="snakeTeam"></span><strong id="snake-over-length">1</strong></div>
            </div>
            <div class="snake-over-actions">
              <a id="snake-cocreate-link" class="snake-chip" href="https://github.com/langgenius/contributors" target="_blank" rel="noopener noreferrer" hidden>${icon('github', 16)}${text('snakeCoCreate')}</a>
              <button id="snake-again-btn" type="button" class="primary" data-text="snakeAgain"></button>
              <button id="snake-over-reset-btn" type="button" class="soft" data-text="snakeReset"></button>
            </div>
          </div>
          <p class="scene-failure" data-text="webgl" hidden></p>
        </div>
        <section class="roster" id="roster" aria-labelledby="roster-heading" tabindex="-1">
          <h3 id="roster-heading" data-text="roster"></h3><p id="roster-intro" data-text="rosterIntro" hidden></p>
          <div id="roster-feedback" class="roster-notice" hidden><p role="status"></p><button id="roster-retry" class="text-button" type="button" data-text="retryRoster"></button></div>
          <div class="roster-filter" hidden>${icon('search', 17)}<input id="roster-filter" type="search" data-label="rosterSearch" data-placeholder="rosterSearch" aria-controls="roster-entries" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
          <p id="roster-no-match" class="roster-notice" role="status" data-text="rosterNoMatch" hidden></p>
          <div id="roster-entries"></div>
        </section>
      </div>
    </section>
  </main>
  <footer>
    <a class="brand" href="./">${wordmark}</a>
    <div class="footer-links">
      <a href="https://github.com/langgenius/contributors" data-text="projectSource"></a>
      <a href="${difyWebsite}" data-text="website"></a>
      <a href="https://github.com/${repository}/contribute" data-text="firstIssues"></a>
    </div>
  </footer>
  <dialog id="share-dialog" class="share-dialog figure-share" aria-labelledby="share-heading">
    <div class="share-dialog-heading">
      <div class="figure-share-title">
        <span class="figure-share-mark">${icon('brandX', 19)}</span>
        <h2 id="share-heading" data-text="share"></h2>
      </div>
      <form method="dialog"><button type="submit" class="soft share-close" data-label="shareClose" autofocus>${icon('close')}</button></form>
    </div>
    <div class="figure-share-layout">
      <div class="figure-share-media" data-state="loading">
        <img id="share-figure-image" width="1200" height="630" alt="" hidden>
        <span class="figure-share-spinner" aria-hidden="true"></span>
      </div>
      <section class="figure-share-copy" aria-labelledby="share-caption-title">
        <h3 id="share-caption-title" data-text="shareCaption"></h3>
        <p id="share-caption" class="share-caption"></p>
      </section>
    </div>
    <div class="figure-share-footer">
      <p id="share-attach-help" class="share-help" data-text="shareAttach" hidden></p>
      <p id="share-form-status" class="share-help" role="status"></p>
      <div class="share-actions">
        <a class="primary" id="share-composer" target="_blank" rel="noopener noreferrer" hidden>${icon('brandX', 16)}<span></span></a>
        <button type="button" class="soft" id="share-download" hidden>${icon('download', 17)}${text('shareDownload')}</button>
        <button type="button" class="soft" id="share-native" data-text="shareNative" hidden></button>
        <button type="button" class="soft" id="share-retry" data-text="shareRetry" hidden></button>
      </div>
    </div>
  </dialog>`

const form = document.querySelector('#lookup')
const handle = document.querySelector('#handle')
const lookupSubmit = document.querySelector('#lookup-submit')
const result = document.querySelector('#lookup-result')
const lookupSupport = document.querySelector('.lookup-support')
const studio = document.querySelector('#studio')
const plaza = document.querySelector('#plaza')
const scene = document.querySelector('#hero-scene')
const roster = document.querySelector('#roster')
const sectionAnchors = new Map([['#studio', studio], ['#plaza', plaza], ['#hero-scene', plaza], ['#roster', roster]])
const sharedStory = document.querySelector('#shared-story')
const sharedTitle = document.querySelector('#shared-title')
const sharedRecord = document.querySelector('#shared-record')
const sharedFeedback = document.querySelector('#shared-feedback')
const draftWarning = document.querySelector('.draft-warning')
const pickerTabs = document.querySelector('#picker-tabs')
const pickerPanel = document.querySelector('#picker-panel')
const partGrid = document.querySelector('#part-grid')
const styleBox = document.querySelector('#style-box')
const styleList = document.querySelector('#style-list')
const paletteNode = document.querySelector('#palettes')
const studioStatus = document.querySelector('#studio-status')
const exportStatus = document.querySelector('#export-status')
const downloadOptions = document.querySelector('.download-options')
const joinLabel = document.querySelector('[data-action="join"] span')
const joinNote = document.querySelector('#join-note')
const locateButton = document.querySelector('[data-action="locate"]')
const rosterNode = document.querySelector('#roster-entries')
const rosterFilter = document.querySelector('#roster-filter')
const rosterNoMatch = document.querySelector('#roster-no-match')
const rosterFeedback = document.querySelector('#roster-feedback')
const languageField = document.querySelector('#language')
const siteNav = document.querySelector('[data-site-nav]')
bindSiteNavigation(siteNav)
const shareDialog = document.querySelector('#share-dialog')
const openShare = createShareDialog(shareDialog, language => trackLaunch('xIntent', language))
const publishedLink = document.querySelector('#published-link')
const featureLabel = document.querySelector('#featured-label')
const featuredRole = document.querySelector('#featured-role')
const featuredProfile = document.querySelector('#featured-profile')
const featuredPublic = document.querySelector('#featured-public')
const clearFeature = document.querySelector('#clear-feature')
const sceneTopbar = document.querySelector('#scene-topbar')
const formationBadge = document.querySelector('#formation-badge')
const snakeCaptionHint = document.querySelector('#snake-caption-hint')
const snakeStartBtn = document.querySelector('#snake-start-btn')
const snakeHud = document.querySelector('#snake-hud')
const snakeTime = document.querySelector('#snake-time')
const snakeLength = document.querySelector('#snake-length')
const snakeRoamBadge = document.querySelector('#snake-roam-badge')
const snakeFeed = document.querySelector('#snake-feed')
const snakeResetBtn = document.querySelector('#snake-reset-btn')
const snakePad = document.querySelector('#snake-pad')
const snakeGameOver = document.querySelector('#snake-gameover')
const snakeOverReason = document.querySelector('#snake-over-reason')
const snakeVictoryTeaser = document.querySelector('#snake-victory-teaser')
const snakeCoCreateLink = document.querySelector('#snake-cocreate-link')
const snakeOverTime = document.querySelector('#snake-over-time')
const snakeOverLength = document.querySelector('#snake-over-length')
const snakeAgainBtn = document.querySelector('#snake-again-btn')
const snakeOverResetBtn = document.querySelector('#snake-over-reset-btn')
const sceneDescription = document.querySelector('#scene-description')
const sceneNotice = document.querySelector('#scene-notice')
const sceneStatus = document.querySelector('#scene-status')
const sceneStart = document.querySelector('#scene-start')
const sceneRetry = document.querySelector('#scene-retry')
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
let rosterRequest
let lookupState
let studioState
let generation
let snapshot
let preview
let studioJob
let previewParts
let plazaJob
let plazaController
let plazaVersion = 0
let plazaParts
let plazaVisible = false
let plazaUnavailable = false
let plazaState = { letter: 'D', mode: 'formation', elapsed: 0, length: 0, caughtCount: 0, roamingActive: false, endReason: null, lastCaughtLogin: '' }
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
  result.classList.toggle('has-contribution', Boolean(contribution))
  const busy = lookupState?.[0] === 'looking'
  result.classList.toggle('is-pending', busy)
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
  sharedTitle.classList.toggle('long-handle', (shared.login?.length ?? 0) > 22)
  sharedRecord.replaceChildren()
  sharedRecord.classList.toggle('is-pending', sharedStatus === 'looking')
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
  const publishing = key?.startsWith('publish') || ['signInError', 'signInRequired', 'indexUnavailable'].includes(key)
  studioStatus.textContent = publishing ? strings[key] : ''
  exportStatus.textContent = key && !publishing && !viewingShare ? strings[key] : ''
  sharedFeedback.hidden = !viewingShare || key !== 'copied'
  sharedFeedback.textContent = sharedFeedback.hidden ? '' : strings.copied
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
  const selection = figure
  const caption = viewingShare ? strings.shareFigureText(login) : strings.shareText(login)
  const details = pngDetails(record)
  const savedImage = published ? publication.image : null
  return openShare({
    url: published || draftLink(), published, caption, language, strings,
    name: `dify-${login || 'figure'}.jpg`,
    async image() {
      if (savedImage) return savedImage
      return exportImage(selection, { ...details, social: true })
    }
  })
}

async function publishFigure() {
  const selection = draftLink()
  const selected = figureKey(selection)
  const model = figure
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
  if (selected !== figureKey()) return status('publishChanged')
  const image = await exportImage(model, { ...pngDetails({ ...record, number: contributorNumber(index, record.login) }), social: true })
  if (selected !== figureKey()) return status('publishChanged')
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

function modelParts(selection) {
  return import('./meshy.js').then(({ loadParts }) => loadParts(absoluteBase, selection)).catch(() => 0)
}

function partSignature(selection) {
  return parts.map(part => selection[part]).join(',')
}

function openStudio() {
  if (studioJob) return studioJob
  const stage = document.querySelector('#preview')
  const loading = document.querySelector('#preview-loading')
  loading.hidden = false
  stage.setAttribute('aria-busy', 'true')
  studioJob = import('./studio.js').then(({ createStudio }) => {
    preview = createStudio(stage, logoSource)
    preview.setFigure(figure)
    return preview
  }).catch(() => {
    stage.querySelector('.preview-failure').hidden = false
    stage.querySelector('.preview-tools').hidden = true
    document.querySelector('[data-action="png"]').disabled = true
    return null
  }).finally(() => {
    stage.removeAttribute('aria-busy')
    loading.hidden = true
  })
  return studioJob
}

async function renderPreview() {
  const selection = figure
  const initialized = Boolean(preview)
  const renderer = await openStudio()
  if (!renderer || figure !== selection) return
  if (initialized) renderer.setFigure(selection)
  const signature = partSignature(selection)
  if (previewParts === signature) return
  await modelParts(selection)
  if (figure !== selection) return
  previewParts = signature
  renderer.setFigure(selection)
}

async function exportImage(selection, options) {
  const renderer = await openStudio()
  if (!renderer) throw new Error('Studio preview unavailable')
  await modelParts(selection)
  renderer.setFigure(selection)
  try {
    return renderer.png(options)
  } finally {
    if (figure !== selection) renderer.setFigure(figure)
  }
}

function renderPlazaHud() {
  const hasEntries = rosterEntries().length > 0
  const inGame = ['scattering', 'playing', 'gameover', 'victory'].includes(plazaState.mode)
  const ended = plazaState.mode === 'gameover' || plazaState.mode === 'victory'
  const victory = plazaState.mode === 'victory'
  scene.classList.toggle('is-snake-active', inGame)
  sceneTopbar.hidden = !plazaController || !hasEntries || inGame
  if (plazaController) formationBadge.textContent = strings.formationTag(plazaState.letter)

  snakeHud.hidden = !inGame
  snakePad.hidden = !['scattering', 'playing'].includes(plazaState.mode)
  snakeGameOver.hidden = !ended
  snakeGameOver.classList.toggle('is-victory', victory)
  snakeVictoryTeaser.hidden = !victory
  snakeCoCreateLink.hidden = !victory
  featureLabel.hidden = !featuredLogin || inGame

  const formattedTime = `${plazaState.elapsed.toFixed(1)}s`
  snakeTime.textContent = formattedTime
  snakeLength.textContent = String(plazaState.length || 1)
  snakeRoamBadge.hidden = !plazaState.roamingActive || ended || plazaState.hasGoal
  if (plazaState.hasGoal && !ended) {
    snakeFeed.textContent = strings.snakeGoalSpawned
  } else {
    snakeFeed.textContent = plazaState.caughtCount > 0 ? strings.snakeCaught(plazaState.lastCaughtLogin) : ''
  }

  if (ended) {
    snakeOverReason.textContent = victory
      ? strings.snakeVictoryTitle
      : plazaState.endReason === 'self' ? strings.snakeOverSelf : strings.snakeOverWall
    snakeOverTime.textContent = formattedTime
    snakeOverLength.textContent = String(plazaState.length || 1)
  }

  snakeCaptionHint.textContent = featuredLogin ? strings.snakeHint : strings.snakePickHint
}

async function renderPlaza(entries = rosterEntries(), focused = featuredLogin) {
  const version = ++plazaVersion
  if (!entries.length) {
    const stage = await plazaJob
    if (version === plazaVersion) stage?.update(entries, focused)
    return
  }
  plazaJob ??= import('./plaza.js').then(({ createPlaza }) => {
    const controller = createPlaza(scene, {
      onPick(picked) {
        focusFigure(picked.login)
      },
      onStateChange(next) {
        plazaState = next
        renderPlazaHud()
      }
    })
    plazaController = controller
    plazaState = { ...plazaState, letter: controller.letter }
    return controller
  }).catch(() => {
    plazaUnavailable = true
    refreshRoster()
    return null
  })
  const stage = await plazaJob
  if (!stage || version !== plazaVersion) return
  stage.update(entries, focused)
  refreshRoster(entries)
  const models = stage.getDisplayEntries().map(entry => entry.figure)
  const signature = [...new Set(models.map(partSignature))].sort().join(';')
  if (plazaParts === signature) return
  await modelParts(models)
  if (version !== plazaVersion) return
  plazaParts = signature
  if (plazaState.mode === 'formation') stage.update(entries, focused)
}

function onVisible(node, show, threshold = 0.15) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.intersectionRatio >= threshold)) return
    observer.disconnect()
    show()
  }, { threshold })
  observer.observe(node)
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

function setFigure(next, activate = false) {
  figure = next
  if (studioJob || activate) void renderPreview()
  syncEditorSelection()
  syncShare()
}

function rosterEntries() {
  if (!temporary) return publicEntries
  return [temporary, ...publicEntries.filter(entry => entry.login.toLowerCase() !== temporary.login.toLowerCase())]
}

function focusFigure(login, returnFocus, reveal = false) {
  const entries = rosterEntries()
  const focused = login ? entries.find(entry => entry.login.toLowerCase() === login.toLowerCase()) : null
  if (featuredLogin !== focused?.login) spotlightReturn = undefined
  featuredLogin = focused?.login
  if (focused) {
    featuredRole.textContent = strings.plazaFocus
    document.querySelector('#featured-handle').textContent = `@${focused.login}`
    featuredProfile.hidden = false
    featuredProfile.href = `https://github.com/${focused.login}`
    featuredPublic.hidden = !focused.url
    if (focused.url) featuredPublic.href = focused.url
  }
  refreshRoster(entries)
  renderPlazaHud()
  if (plazaVisible || plazaJob || (focused && returnFocus)) void renderPlaza(entries, featuredLogin)
  if (returnFocus && focused) {
    spotlightReturn = returnFocus
    if (reveal || window.matchMedia('(max-width: 780px)').matches) {
      scene.scrollIntoView({ block: 'nearest' })
      featureLabel.focus({ preventScroll: true })
    } else {
      returnFocus()?.focus({ preventScroll: true })
    }
  }
}

clearFeature.addEventListener('click', () => {
  const restoreFocus = spotlightReturn
  focusFigure(null)
  const returnTarget = restoreFocus?.() || plaza
  returnTarget.focus()
})

function triggerSnake(direction = 'right') {
  if (!plazaController || !featuredLogin) return
  if (plazaController.startGame(direction)) {
    scene.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
}

snakeStartBtn.addEventListener('click', () => triggerSnake('right'))
snakeResetBtn.addEventListener('click', () => plazaController?.resetToFormation())
snakeOverResetBtn.addEventListener('click', () => plazaController?.resetToFormation())
snakeAgainBtn.addEventListener('click', () => plazaController?.restartGame('right'))
snakePad.addEventListener('click', event => {
  const dir = event.target.closest('button')?.dataset.dir
  if (dir) plazaController?.setDirection(dir)
})

const snakeKeyMap = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right'
}

window.addEventListener('keydown', event => {
  if (!plazaController || shareDialog.open || event.metaKey || event.ctrlKey || event.altKey) return
  const active = document.activeElement
  if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return

  const dir = snakeKeyMap[event.code] || snakeKeyMap[event.key]
  const mode = plazaState.mode

  if (mode === 'formation' && featuredLogin) {
    if (dir || event.code === 'Space') {
      event.preventDefault()
      triggerSnake(dir || 'right')
    }
    return
  }

  if (mode === 'scattering' || mode === 'playing') {
    if (dir) {
      event.preventDefault()
      plazaController.setDirection(dir)
    } else if (event.code === 'Escape' || event.code === 'KeyR') {
      event.preventDefault()
      plazaController.resetToFormation()
    } else if (event.code === 'Space') {
      event.preventDefault()
    }
    return
  }

  if (mode === 'gameover' || mode === 'victory') {
    if (event.code === 'Space' || event.code === 'Enter') {
      event.preventDefault()
      plazaController.restartGame('right')
    } else if (event.code === 'Escape' || event.code === 'KeyR') {
      event.preventDefault()
      plazaController.resetToFormation()
    }
  }
})

function filterRoster() {
  const query = rosterFilter.value.trim().replace(/^@/, '').toLowerCase()
  let matched = false
  for (const item of rosterNode.querySelectorAll('[data-login]')) {
    item.hidden = !item.dataset.login.toLowerCase().includes(query)
    matched ||= !item.hidden
  }
  rosterNoMatch.hidden = !query || matched
}

rosterFilter.addEventListener('input', filterRoster)

function refreshRoster(entries = rosterEntries()) {
  rosterNode.replaceChildren()
  roster.hidden = !entries.length
  document.querySelector('#roster-intro').hidden = !entries.length
  rosterFilter.parentElement.hidden = entries.length < 6
  if (rosterFilter.parentElement.hidden) rosterFilter.value = ''
  const notice = rosterStatus || (!publicEntries.length ? 'emptyRoster' : '')
  const unavailable = rosterStatus === 'rosterUnavailable'
  rosterFeedback.hidden = !unavailable || !entries.length
  rosterFeedback.querySelector('p').textContent = rosterFeedback.hidden ? '' : strings.rosterUnavailable
  for (const entry of entries) {
    const item = Object.assign(document.createElement('button'), { type: 'button', className: 'roster-figure' })
    item.dataset.login = entry.login
    item.setAttribute('aria-pressed', String(entry.login === featuredLogin))
    item.append(Object.assign(document.createElement('strong'), { textContent: `@${entry.login}` }))
    if (entry === temporary) item.append(Object.assign(document.createElement('span'), { textContent: strings.thisVisit }))
    item.addEventListener('click', () => focusFigure(entry.login, () => rosterNode.querySelector(`[data-login="${CSS.escape(entry.login)}"]`)))
    rosterNode.append(item)
  }
  filterRoster()
  sceneDescription.hidden = !entries.length
  sceneNotice.hidden = Boolean(entries.length)
  sceneStart.hidden = Boolean(rosterStatus)
  sceneRetry.hidden = !unavailable
  sceneFailure.hidden = !entries.length || !plazaUnavailable
  sceneStatus.textContent = notice ? strings[notice] : ''
  claimCaption.hidden = !publicEntries.length
  claimCount.textContent = publicEntries.length ? strings.claims(publicEntries.length) : ''
  renderPlazaHud()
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
  renderPlazaHud()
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
  status(undefined)
  document.querySelector('.hero').before(studio)
  setHeroHeading('h2')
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
  status(undefined)
  plaza.before(studio)
  setHeroHeading('h1')
  preview?.reset()
  if (!keepFigure) setFigure({ ...initial })
}

function setHeroHeading(tag) {
  const heading = document.querySelector('.hero-title')
  if (heading.localName === tag) return
  const next = Object.assign(document.createElement(tag), { className: heading.className })
  next.append(...heading.childNodes)
  heading.replaceWith(next)
}

function scrollToSection(behavior = 'auto') {
  const target = sectionAnchors.get(location.hash)
  const section = target === roster && roster.hidden ? plaza : target
  section?.scrollIntoView({ block: 'start', behavior })
}

window.addEventListener('hashchange', () => {
  syncNavigation()
  if (shareDialog.open) shareDialog.close()
  const selection = readShareUrl(location.hash)
  const params = new URLSearchParams(location.hash.slice(1))
  draftWarning.hidden = Boolean(selection) || !params.has('figure')
  if (selection) {
    showSharedFigure(selection)
    studio.scrollIntoView({ behavior: 'instant' })
    return
  }
  if (!draftWarning.hidden) {
    showEditor(true)
    if (languages.includes(params.get('lang'))) applyLanguage(params.get('lang'))
    document.querySelector('.hero').scrollIntoView({ block: 'start' })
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
downloadOptions.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !downloadOptions.open) return
  downloadOptions.open = false
  downloadOptions.querySelector('summary').focus()
})
app.addEventListener('click', event => {
  if (downloadOptions.open && !downloadOptions.contains(event.target)) downloadOptions.open = false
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
    setFigure({ ...figure, [activeParts[activeGroup]]: Number(style) }, true)
  }
  if (palette) {
    setFigure({ ...figure, [palette]: Number(color) }, true)
  }
  if (action === 'left' || action === 'right') {
    if (!studioJob) void renderPreview()
    const renderer = await openStudio()
    renderer?.rotate((action === 'left' ? -1 : 1) * Math.PI / 6)
  }
  if (action === 'shuffle') setFigure(randomFigure(), true)
  if (action === 'reset') {
    setFigure({ ...initial }, true)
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
  if (action === 'locate') focusFigure(temporary?.login, () => locateButton, true)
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
    downloadOptions.open = false
    downloadOptions.querySelector('summary').focus({ preventScroll: true })
    const contributor = contribution
    const name = `dify-${contributor?.login || 'figure'}${action === 'stl' ? '-80mm' : ''}.${action}`
    clicked.disabled = true
    status(action === 'stl' ? 'exporting' : 'savingPng')
    try {
      const pngStatus = contributor?.number ? 'savedPng' : contributor ? 'savedPngIndex' : 'savedPngLookup'
      const file = action === 'stl' ? await downloadSTL(figure) : await exportImage(figure, pngDetails(contributor))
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

function loadRoster() {
  if (import.meta.env.DEV) {
    const rawDemo = pageUrl.searchParams.get('demo')
    if (rawDemo !== null && /^\d+$/.test(rawDemo)) {
      const count = Math.min(200, Number(rawDemo))
      let seed = 20261203
      const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
      publicEntries = Array.from({ length: count }, (_, i) => ({
        login: `dev-${String(i + 1).padStart(3, '0')}`,
        figure: { ...randomFigure(rand), outfit: i % 8 }
      }))
      rosterStatus = ''
      focusFigure(featuredLogin)
      return Promise.resolve()
    }
  }
  if (rosterRequest) return rosterRequest
  rosterStatus = 'rosterLoading'
  refreshRoster()
  rosterRequest = loadPublicClaims(new URL('api/claims', absoluteBase)).then(entries => {
    publicEntries = entries
    rosterStatus = ''
    focusFigure(featuredLogin)
  }).catch(() => {
    rosterStatus = 'rosterUnavailable'
    refreshRoster()
  }).finally(() => { rosterRequest = undefined })
  return rosterRequest
}

for (const retry of [sceneRetry, document.querySelector('#roster-retry')]) {
  retry.addEventListener('click', async () => {
    await loadRoster()
    if (document.activeElement === document.body) (retry.offsetParent ? retry : plaza).focus()
  })
}
loadRoster()
onVisible(document.querySelector('#preview'), renderPreview, 0.33)
onVisible(styleList, () => styleList.style.setProperty('--part-previews', `url('${previewsSource}')`))
onVisible(scene, () => {
  plazaVisible = true
  void renderPlaza()
})

if (viewingShare && pageUrl.searchParams.get('share') === 'x') {
  pageUrl.searchParams.delete('share')
  history.replaceState(history.state, '', pageUrl)
  void shareToX()
}
