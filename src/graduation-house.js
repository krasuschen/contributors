import { versionLabel } from './graduation-data.js'
import { houseMessages } from './graduation-house-messages.js'
import { icon } from './icons.js'

function recordRow(record, strings, mergedTime, onReview) {
  const row = document.createElement('li')
  const review = document.createElement('button')
  review.type = 'button'
  review.className = 'house-review'
  review.dataset.number = String(record.number)
  review.setAttribute('aria-haspopup', 'dialog')
  review.setAttribute('aria-controls', 'graduation-roundtable')
  review.addEventListener('click', () => onReview(record, review))
  const title = document.createElement('span')
  const number = document.createElement('span')
  number.className = 'result-identity'
  number.textContent = '#' + record.number
  title.append(number, ' ', record.title)
  const action = document.createElement('span')
  action.className = 'house-review-action'
  action.textContent = strings.roundtable
  action.insertAdjacentHTML('beforeend', icon('right', 14))
  review.append(title, action)
  const meta = document.createElement('div')
  meta.className = 'share-help'
  const time = document.createElement('time')
  time.dateTime = record.mergedAt
  time.textContent = mergedTime.format(new Date(record.mergedAt)) + ' UTC'
  meta.append(record.author ? '@' + record.author + ' · ' : '', strings.mergedAt, time)
  const source = document.createElement('a')
  source.href = record.url
  source.target = '_blank'
  source.rel = 'noopener noreferrer'
  source.dataset.number = String(record.number)
  source.textContent = strings.github
  source.setAttribute('aria-label', strings.github + ' · #' + record.number)
  meta.append(' · ', source)
  row.append(review, meta)
  return row
}

export function createGraduationHouse(trigger, language, feed, onReview, onClose, { onOpen, releasePicker } = {}) {
  const strings = houseMessages[language]
  const mergedTime = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
  const dialog = document.createElement('dialog')
  dialog.id = 'graduation-house'
  dialog.className = 'share-dialog graduation-house'
  dialog.setAttribute('aria-labelledby', 'house-title')
  dialog.innerHTML = `
    <div class="share-dialog-heading">
      <div><h2 id="house-title">${strings.title}</h2><p class="lookup-help" id="house-release"></p></div>
      <form method="dialog"><button type="submit" class="soft share-close" aria-label="${strings.close}" autofocus>${icon('close')}</button></form>
    </div>
    <label class="handle-field" hidden>
      <span aria-hidden="true">#</span>
      <input type="search" aria-label="${strings.search}" placeholder="${strings.placeholder}" autocomplete="off">
    </label>
    <p class="lookup-help" role="status" aria-live="polite"></p>
    <button type="button" class="text-button" hidden>${strings.retry}</button>
    <a class="text-link house-note-source" target="_blank" rel="noopener noreferrer" hidden>${strings.github}</a>
    <ol class="house-records" aria-label="${strings.list}"></ol>
    <p class="lookup-help house-source">${strings.source}</p>`
  document.body.append(dialog)
  const caption = dialog.querySelector('#house-release')
  const field = dialog.querySelector('label')
  const search = field.querySelector('input')
  const status = dialog.querySelector('[role="status"]')
  const retry = dialog.querySelector('.text-button')
  const noteSource = dialog.querySelector('.house-note-source')
  const list = dialog.querySelector('ol')
  const pickerHome = releasePicker?.parentElement
  const afterPicker = releasePicker?.nextElementSibling
  let release, opener, requested
  let unsubscribe
  let state = { status: 'loading', records: [] }

  function render() {
    const { records } = state
    const query = search.value.trim().toLowerCase()
    const matches = requested
      ? records.filter(record => record.number === requested.number)
      : records.filter(record => (`#${record.number} ${record.title} @${record.author || ''}`).toLowerCase().includes(query))
    const focus = list.contains(document.activeElement) && document.activeElement
    const number = focus?.dataset?.number
    list.replaceChildren(...matches.map(record => recordRow(record, strings, mergedTime, onReview)))
    if (number) list.querySelector(`${focus.tagName}[data-number="${number}"]`)?.focus({ preventScroll: true })
    field.hidden = state.status === 'ready' && !records.length && !query
    retry.hidden = state.status !== 'error'
    const missing = requested && state.status === 'ready' && !matches.length
    noteSource.hidden = !(missing && requested.url)
    if (noteSource.hidden) noteSource.removeAttribute('href')
    else noteSource.href = requested.url
    let message = ''
    if (missing) message = strings.missing(requested.number)
    else if (state.status === 'error') message = strings.unavailable
    else if (state.status === 'loading') message = strings.loading
    else if (state.status === 'pending') message = state.retryAfter >= 60 ? strings.resume(Math.ceil(state.retryAfter / 60)) : strings.checking
    const count = query ? strings.matches(matches.length, records.length) : strings.total(records.length)
    status.textContent = records.length && !missing ? [count, message].filter(Boolean).join(' · ') : message || strings.empty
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
    if (dialog.open) render()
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

  function open(returnTo = trigger) {
    if (!release || dialog.open) return
    search.value = ''
    requested = undefined
    show(returnTo)
  }

  function openForPR(number, returnTo, sourceUrl) {
    if (!release || !Number.isSafeInteger(number) || number <= 0) return
    const original = `https://github.com/${release.repository}/pull/${number}`
    requested = { number, url: sourceUrl === original ? original : null }
    search.value = '#' + number
    show(returnTo)
  }

  function restorePicker() {
    if (releasePicker?.parentElement === dialog) pickerHome.insertBefore(releasePicker, afterPicker)
  }

  function close() {
    requested = opener = undefined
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
  search.addEventListener('input', () => {
    if (requested) {
      requested = undefined
      onClose?.()
    }
    render()
  })
  retry.addEventListener('click', feed.retry)
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      dialog.close()
    }
    if (event.key !== 'Tab') return
    const controls = [...dialog.querySelectorAll('button:enabled, input:enabled, select:enabled, a[href]')]
      .filter(control => control.getClientRects().length)
    const first = controls[0]
    const last = controls.at(-1)
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault()
      const next = event.shiftKey ? last : first
      next.focus()
    }
  })
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    restorePicker()
    stop()
    requested = undefined
    if (opener) {
      const target = opener.isConnected ? opener : trigger
      opener = undefined
      if (!target.disabled) target.focus({ preventScroll: true })
      onClose?.()
    }
  })
  return { open, openForPR, setRelease, close, get isOpen() { return dialog.open } }
}
