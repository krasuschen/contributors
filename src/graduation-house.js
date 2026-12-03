import { versionLabel } from './graduation-data.js'
import { houseMessages } from './graduation-house-messages.js'
import { icon } from './icons.js'
import { keepDialogFocus } from './dialog-focus.js'

const rowsPerPage = 36

function recordRow(record, strings, mergedTime, onReview) {
  const row = document.createElement('li')
  const review = document.createElement('button')
  review.type = 'button'
  review.className = 'house-record house-review'
  review.dataset.number = String(record.number)
  review.setAttribute('aria-haspopup', 'dialog')
  review.setAttribute('aria-controls', 'graduation-roundtable')
  review.addEventListener('click', () => onReview(record, review))
  const number = document.createElement('span')
  number.className = 'house-record-number'
  number.textContent = '#' + record.number
  const detail = document.createElement('span')
  detail.className = 'house-record-detail'
  const title = document.createElement('strong')
  title.textContent = record.title
  const meta = document.createElement('span')
  meta.className = 'house-record-meta'
  const time = document.createElement('time')
  time.dateTime = record.mergedAt
  time.textContent = mergedTime.format(new Date(record.mergedAt)) + ' UTC'
  meta.append(record.author ? '@' + record.author + ' · ' : '', strings.mergedAt, time)
  detail.append(title, meta)
  const arrow = document.createElement('span')
  arrow.className = 'house-record-arrow'
  arrow.textContent = strings.roundtable
  arrow.insertAdjacentHTML('beforeend', icon('right', 16))
  review.append(number, detail, arrow)
  const source = document.createElement('a')
  source.className = 'house-record-source'
  source.href = record.url
  source.target = '_blank'
  source.rel = 'noopener noreferrer'
  source.dataset.number = String(record.number)
  source.textContent = strings.github
  source.setAttribute('aria-label', strings.github + ' · #' + record.number)
  row.append(review, source)
  return row
}

export function createGraduationHouse(trigger, language, feed, onReview, onClose, { onOpen, releasePicker } = {}) {
  const strings = houseMessages[language]
  const mergedTime = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
  const dialog = document.createElement('dialog')
  dialog.id = 'graduation-house'
  dialog.className = 'share-dialog graduation-house'
  dialog.setAttribute('aria-labelledby', 'house-title')
  dialog.setAttribute('aria-describedby', 'house-release')
  dialog.innerHTML = `
    <div class="share-dialog-heading">
      <div class="house-heading-copy">
        <span class="house-mark">${icon('pull', 20)}</span>
        <div><h2 id="house-title">${strings.title}</h2><p id="house-release"></p></div>
      </div>
      <form method="dialog"><button type="submit" class="soft share-close" aria-label="${strings.close}" autofocus>${icon('close')}</button></form>
    </div>
    <div class="house-search" hidden>
      <label>${icon('search', 17)}
        <input type="search" aria-label="${strings.search}" aria-controls="house-records" placeholder="${strings.placeholder}" autocomplete="off">
      </label>
      <button type="button" class="house-clear" aria-label="${strings.clear}" hidden>${icon('close', 17)}</button>
    </div>
    <div class="house-status-row" data-state="empty">
      <p id="house-status" role="status"></p>
      <button type="button" class="text-button house-all" hidden>${strings.all}</button>
      <button type="button" class="soft house-retry" hidden>${strings.retry}</button>
    </div>
    <a class="text-link house-note-source" target="_blank" rel="noopener noreferrer" hidden>${strings.github}</a>
    <ol id="house-records" class="house-records" role="list" aria-label="${strings.list}" hidden></ol>
    <div class="house-footer">
      <button type="button" class="soft house-more" aria-controls="house-records" hidden></button>
      <p class="house-source">${strings.source}</p>
    </div>`
  document.body.append(dialog)
  const caption = dialog.querySelector('#house-release')
  const closeButton = dialog.querySelector('.share-close')
  const field = dialog.querySelector('.house-search')
  const search = field.querySelector('input')
  const clear = field.querySelector('.house-clear')
  const status = dialog.querySelector('#house-status')
  const retry = dialog.querySelector('.house-retry')
  const showAll = dialog.querySelector('.house-all')
  const showMore = dialog.querySelector('.house-more')
  const noteSource = dialog.querySelector('.house-note-source')
  const list = dialog.querySelector('#house-records')
  const pickerHome = releasePicker?.parentElement
  const afterPicker = releasePicker?.nextElementSibling
  let release, opener, requested, scope
  let unsubscribe
  let state = { status: 'loading', records: [] }

  let drawnRecords, drawnQuery, drawnRequest, drawnScope, drawnLimit
  let rowLimit = rowsPerPage

  function render() {
    const { records } = state
    const query = search.value.trim().toLowerCase()
    const scoped = scope ? records.filter(record => scope.has(record.number)) : records
    const matches = requested
      ? records.filter(record => record.number === requested.number)
      : scoped.filter(record => (`#${record.number} ${record.title} @${record.author || ''}`).toLowerCase().includes(query))
    if (drawnRecords !== records || drawnQuery !== query || drawnRequest !== requested || drawnScope !== scope || drawnLimit !== rowLimit) {
      const focused = list.contains(document.activeElement) ? document.activeElement : null
      list.replaceChildren(...matches.slice(0, rowLimit).map(record => recordRow(record, strings, mergedTime, onReview)))
      if (focused?.dataset.number) {
        const selector = `${focused.tagName}[data-number="${focused.dataset.number}"]`
        const replacement = list.querySelector(selector) || search
        replacement.focus({ preventScroll: true })
      }
      drawnRecords = records
      drawnQuery = query
      drawnRequest = requested
      drawnScope = scope
      drawnLimit = rowLimit
    }
    field.hidden = !records.length && !query
    clear.hidden = !search.value
    list.hidden = !matches.length
    retry.hidden = state.status !== 'error'
    showAll.hidden = !scope
    showMore.hidden = matches.length <= rowLimit
    if (!showMore.hidden) showMore.textContent = strings.more(Math.min(rowsPerPage, matches.length - rowLimit))
    const missing = requested && state.status === 'ready' && !matches.length
    noteSource.hidden = !(missing && requested.url)
    if (noteSource.hidden) noteSource.removeAttribute('href')
    else noteSource.href = requested.url

    let message = ''
    if (missing) message = strings.missing(requested.number)
    else if (state.status === 'error') message = records.length ? strings.refreshFailed : strings.unavailable
    else if (state.status === 'loading') message = strings.loading
    else if (state.status === 'pending') message = state.retryAfter >= 60 ? strings.resume(Math.ceil(state.retryAfter / 60))
      : records.length ? strings.preparingMore : strings.preparing
    const count = query ? strings.matches(matches.length, scoped.length) : scope ? strings.chapter(scoped.length) : strings.total(records.length)
    const summary = query && !matches.length ? strings.noMatches : count
    const text = records.length && !missing ? [summary, message].filter(Boolean).join(' · ') : message || strings.empty
    if (status.textContent !== text) status.textContent = text
    status.parentElement.dataset.state = state.status === 'ready' && !matches.length ? 'empty' : state.status
    if (requested && !requested.opened && matches.length && dialog.open) {
      requested.opened = true
      onReview(matches[0], list.querySelector('button[data-number]'))
    }
  }

  function stop() {
    unsubscribe?.()
    unsubscribe = undefined
  }

  function receive(next) {
    state = next
    if (dialog.open) {
      const retryFocused = document.activeElement === retry
      render()
      if (retryFocused && retry.hidden) (field.hidden ? closeButton : search).focus({ preventScroll: true })
    }
  }

  function show(returnTo) {
    onOpen?.(requested?.number || 'list')
    if (dialog.open) return render()
    opener = returnTo || trigger
    if (releasePicker) field.before(releasePicker)
    caption.textContent = strings.release(versionLabel(release.tag))
    dialog.showModal()
    unsubscribe = feed.subscribe(receive)
  }

  function open(returnTo = trigger, numbers) {
    if (!release || dialog.open) return
    search.value = ''
    rowLimit = rowsPerPage
    requested = undefined
    scope = numbers ? new Set(numbers) : undefined
    show(returnTo)
  }

  function openForPR(number, returnTo, sourceUrl) {
    if (!release || !Number.isSafeInteger(number) || number <= 0) return
    scope = undefined
    rowLimit = rowsPerPage
    const original = `https://github.com/${release.repository}/pull/${number}`
    requested = { number, url: sourceUrl === original ? original : null }
    search.value = '#' + number
    show(returnTo)
  }

  function restorePicker() {
    if (releasePicker?.parentElement === dialog) pickerHome.insertBefore(releasePicker, afterPicker)
  }

  function close() {
    scope = requested = opener = undefined
    stop()
    if (dialog.open) dialog.close()
    restorePicker()
  }

  function setRelease(next) {
    if (release?.tag === next?.tag && release?.repository === next?.repository &&
        release?.baseSha === next?.baseSha && release?.headSha === next?.headSha) return
    close()
    release = next
    trigger.disabled = !next
    state = { status: 'loading', records: [] }
    search.value = ''
    render()
  }

  trigger.disabled = true
  trigger.setAttribute('aria-haspopup', 'dialog')
  trigger.setAttribute('aria-controls', dialog.id)
  trigger.addEventListener('click', () => open())
  keepDialogFocus(dialog)
  function updateSearch() {
    rowLimit = rowsPerPage
    list.scrollTop = 0
    if (requested) {
      requested = undefined
      onClose?.()
    }
    render()
  }
  search.addEventListener('input', updateSearch)
  clear.addEventListener('click', () => {
    search.value = ''
    search.focus()
    updateSearch()
  })
  showAll.addEventListener('click', () => {
    scope = undefined
    rowLimit = rowsPerPage
    list.scrollTop = 0
    render()
    const target = field.hidden ? closeButton : search
    target.focus()
  })
  showMore.addEventListener('click', () => {
    const firstNew = rowLimit
    rowLimit += rowsPerPage
    render()
    list.children[firstNew]?.querySelector('button')?.focus()
  })
  retry.addEventListener('click', feed.retry)
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      dialog.close()
    }
  })
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    restorePicker()
    stop()
    scope = requested = undefined
    if (opener) {
      const target = opener.isConnected ? opener : trigger
      opener = undefined
      if (!target.disabled) target.focus({ preventScroll: true })
      onClose?.()
    }
  })
  return {
    open, openForPR, setRelease, close,
    showError(message) { status.textContent = message },
    get isOpen() { return dialog.open }
  }
}
