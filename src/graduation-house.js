import { versionLabel } from './graduation-data.js'
import { houseMessages } from './graduation-house-messages.js'
import { isGraduationTag } from './graduation-releases.js'
import { repositoryPattern } from './github.js'
import { icon } from './icons.js'
import { keepDialogFocus } from './dialog-focus.js'
import './graduation-house.css'

function recordRow(record, strings, mergedTime) {
  const row = document.createElement('li')
  const link = document.createElement('a')
  link.className = 'house-record'
  link.href = record.url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.dataset.number = String(record.number)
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
  arrow.innerHTML = icon('right', 16)
  link.append(number, detail, arrow)
  row.append(link)
  return row
}

export function createGraduationHouse(trigger, language = 'zh-CN') {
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
        <span class="house-mark">${icon('house', 20)}</span>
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
      <button type="button" class="soft house-retry" hidden>${strings.retry}</button>
    </div>
    <ol id="house-records" class="house-records" role="list" aria-label="${strings.list}" hidden></ol>
    <div class="house-footer">
      <p class="house-source">${strings.source}</p>
      <a class="text-link" id="house-notes" target="_blank" rel="noopener noreferrer" hidden>${icon('github', 17)}${strings.notes}</a>
    </div>`
  document.body.append(dialog)
  const caption = dialog.querySelector('#house-release')
  const closeButton = dialog.querySelector('.share-close')
  const field = dialog.querySelector('.house-search')
  const search = field.querySelector('input')
  const clear = field.querySelector('.house-clear')
  const status = dialog.querySelector('#house-status')
  const retry = dialog.querySelector('.house-retry')
  const notes = dialog.querySelector('#house-notes')
  const list = dialog.querySelector('#house-records')
  let release
  let job
  let timer
  let records = []
  let message = ''
  let state = 'empty'
  let drawnRecords
  let drawnQuery

  function render() {
    if (!records.length) search.value = ''
    const query = search.value.trim().toLowerCase()
    const matches = records.filter(record =>
      (`#${record.number} ${record.title} @${record.author || ''}`).toLowerCase().includes(query))
    field.hidden = !records.length
    clear.hidden = !search.value
    list.hidden = !matches.length
    if (drawnRecords !== records || drawnQuery !== query) {
      const focused = list.contains(document.activeElement) ? document.activeElement.dataset.number : null
      list.replaceChildren(...matches.map(record => recordRow(record, strings, mergedTime)))
      if (focused) (list.querySelector(`a[data-number="${focused}"]`) || search).focus({ preventScroll: true })
      drawnRecords = records
      drawnQuery = query
    }
    const count = query ? strings.matches(matches.length, records.length) : strings.total(records.length)
    const summary = query && !matches.length ? strings.noMatches : count
    const text = records.length ? [summary, message].filter(Boolean).join(' · ') : message || strings.empty
    if (status.textContent !== text) status.textContent = text
    status.parentElement.dataset.state = state === 'ready' && !matches.length ? 'empty' : state
    retry.hidden = state !== 'error'
  }

  function stop() {
    clearTimeout(timer)
    job?.abort()
    job = null
  }

  async function load() {
    stop()
    if (!release || !dialog.open) return
    const request = new AbortController()
    job = request
    const retrying = document.activeElement === retry
    if (retrying || (!records.length && state !== 'pending')) {
      state = 'pending'
      message = records.length ? strings.preparingMore : strings.loading
      render()
    }
    try {
      const response = await fetch('/api/graduation/releases/' + encodeURIComponent(release.tag) + '/merges', {
        cache: 'no-store', signal: AbortSignal.any([request.signal, AbortSignal.timeout(75000)])
      })
      if (request.signal.aborted) return
      const wait = Number(response.headers.get('Retry-After'))
      let pending = response.status === 503 && Number.isFinite(wait) && wait > 0
      if (!pending) {
        if (!response.ok) throw new Error('Missing merge records')
        const data = await response.json()
        if (request.signal.aborted) return
        if (!['pending', 'ready'].includes(data?.status) || !Array.isArray(data.records) ||
            data.records.some(item => !Number.isSafeInteger(item?.number) || item.number <= 0 ||
              item.url !== `https://github.com/${release.repository}/pull/${item.number}` ||
              typeof item.title !== 'string' || !Number.isFinite(Date.parse(item.mergedAt)))) {
          throw new Error('Invalid merge records')
        }
        pending = data.status === 'pending'
        if (!pending || data.records.length) {
          const verified = new Map((pending ? records : []).map(record => [record.number, record]))
          for (const record of data.records) verified.set(record.number, record)
          records = [...verified.values()].sort((a, b) => Date.parse(b.mergedAt) - Date.parse(a.mergedAt) || b.number - a.number)
        }
      }
      state = pending ? 'pending' : records.length ? 'ready' : 'empty'
      message = pending ? (records.length ? strings.preparingMore : strings.preparing) : ''
      render()
      if (pending) {
        const delay = Number.isFinite(wait) && wait > 0 ? wait : 3
        timer = setTimeout(load, Math.max(1, Math.min(3600, delay)) * 1000)
      }
    } catch {
      if (request.signal.aborted) return
      state = 'error'
      message = records.length ? strings.refreshFailed : strings.unavailable
      render()
    } finally {
      if (retrying && !request.signal.aborted && dialog.open && !dialog.contains(document.activeElement)) {
        const next = [retry, search, closeButton].find(control => control.getClientRects().length)
        next?.focus({ preventScroll: true })
      }
    }
  }

  function open() {
    if (!release || dialog.open) return
    caption.textContent = strings.release(versionLabel(release.tag))
    dialog.showModal()
    load()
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
    notes.hidden = !(isGraduationTag(next?.tag) && repositoryPattern.test(next?.repository))
    if (notes.hidden) notes.removeAttribute('href')
    else notes.href = `https://github.com/${next.repository}/releases/tag/${encodeURIComponent(next.tag)}`
    records = []
    message = ''
    state = 'empty'
    search.value = ''
    render()
  }

  trigger.disabled = true
  trigger.setAttribute('aria-haspopup', 'dialog')
  trigger.setAttribute('aria-controls', dialog.id)
  keepDialogFocus(dialog)
  trigger.addEventListener('click', open)
  search.addEventListener('input', render)
  clear.addEventListener('click', () => {
    search.value = ''
    search.focus()
    render()
  })
  retry.addEventListener('click', load)
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    close()
  })
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    stop()
    if (!trigger.disabled) trigger.focus({ preventScroll: true })
  })
  return { open, setRelease, close }
}
