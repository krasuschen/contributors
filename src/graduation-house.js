import { versionLabel } from './graduation-data.js'
import { houseMessages } from './graduation-house-messages.js'
import { icon } from './icons.js'
import './graduation-house.css'

function recordRow(record, strings, mergedTime, onReview) {
  const row = document.createElement('li')
  const link = document.createElement('a')
  link.className = 'result-link'
  link.href = record.url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.dataset.number = String(record.number)
  const number = document.createElement('span')
  number.className = 'result-identity'
  number.textContent = '#' + record.number
  link.append(number, ' ', record.title)
  const meta = document.createElement('div')
  meta.className = 'share-help'
  const time = document.createElement('time')
  time.dateTime = record.mergedAt
  time.textContent = mergedTime.format(new Date(record.mergedAt)) + ' UTC'
  meta.append(record.author ? '@' + record.author + ' · ' : '', strings.mergedAt, time)
  const review = document.createElement('button')
  review.type = 'button'
  review.className = 'text-button'
  review.dataset.number = String(record.number)
  review.textContent = strings.roundtable
  review.setAttribute('aria-label', strings.roundtable + ' · #' + record.number)
  review.setAttribute('aria-haspopup', 'dialog')
  review.addEventListener('click', () => onReview(record, review))
  row.append(link, meta, review)
  return row
}

export function createGraduationHouse(trigger, language, feed, onReview) {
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
    <ol class="house-records" aria-label="${strings.list}"></ol>
    <p class="lookup-help house-source">${strings.source}</p>`
  document.body.append(dialog)
  const caption = dialog.querySelector('#house-release')
  const field = dialog.querySelector('label')
  const search = field.querySelector('input')
  const status = dialog.querySelector('[role="status"]')
  const retry = dialog.querySelector('.text-button')
  const list = dialog.querySelector('ol')
  let release
  let unsubscribe
  let records = []
  let message = ''

  function render() {
    const query = search.value.trim().toLowerCase()
    const matches = records.filter(record =>
      (`#${record.number} ${record.title} @${record.author || ''}`).toLowerCase().includes(query))
    const focus = list.contains(document.activeElement) && document.activeElement
    const number = focus?.dataset?.number
    list.replaceChildren(...matches.map(record => recordRow(record, strings, mergedTime, onReview)))
    if (number) list.querySelector(`${focus.tagName}[data-number="${number}"]`)?.focus({ preventScroll: true })
    field.hidden = !records.length
    const count = query ? strings.matches(matches.length, records.length) : strings.total(records.length)
    status.textContent = records.length ? [count, message].filter(Boolean).join(' · ') : message || strings.empty
  }

  function stop() {
    unsubscribe?.()
    unsubscribe = undefined
  }

  function receive(state) {
    records = state.records
    retry.hidden = state.status !== 'error'
    if (state.status === 'error') message = strings.unavailable
    else if (state.status === 'loading') message = strings.loading
    else if (state.status === 'pending') {
      message = state.retryAfter >= 60 ? strings.resume(Math.ceil(state.retryAfter / 60)) : strings.checking
    } else message = ''
    render()
  }

  function open() {
    if (!release || dialog.open) return
    caption.textContent = strings.release(versionLabel(release.tag))
    dialog.showModal()
    unsubscribe = feed.subscribe(receive)
  }

  function close() {
    stop()
    if (dialog.open) dialog.close()
  }

  function setRelease(next) {
    if (release?.tag === next?.tag && release?.repository === next?.repository &&
        release?.baseSha === next?.baseSha && release?.headSha === next?.headSha) return
    close()
    release = next
    trigger.disabled = !next
    records = []
    message = ''
    search.value = ''
    render()
  }

  trigger.disabled = true
  trigger.setAttribute('aria-haspopup', 'dialog')
  trigger.setAttribute('aria-controls', dialog.id)
  trigger.addEventListener('click', open)
  search.addEventListener('input', render)
  retry.addEventListener('click', feed.retry)
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
    if (event.key !== 'Tab') return
    const controls = [...dialog.querySelectorAll('button:enabled, input:enabled, a[href]')]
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
    stop()
    if (!trigger.disabled) trigger.focus({ preventScroll: true })
  })
  return { open, setRelease, close }
}
