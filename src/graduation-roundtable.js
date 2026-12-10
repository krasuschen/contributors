import { drawPortrait } from './graduation-stage.js'
import { keepDialogFocus } from './dialog-focus.js'
import { fetchReviewPage, roundtableCast, roundtableSeats } from './graduation-roundtable-data.js'
import { roundtableMessages } from './graduation-roundtable-messages.js'
import { sceneMessages } from './graduation-scene-messages.js'
import { issueEncounter, issueLabel, sameIssues, validIssue } from './graduation-issue-links.js'
import { icon } from './icons.js'
import './graduation-roundtable.css'

export function createRoundtable({ language, getAtlas, onDismiss, subscribeMerges }) {
  const copy = roundtableMessages[language]
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
  const dialog = document.createElement('dialog')
  dialog.id = 'graduation-roundtable'
  dialog.className = 'share-dialog graduation-roundtable'
  dialog.setAttribute('aria-labelledby', 'roundtable-title')
  dialog.innerHTML = `
    <div class="share-dialog-heading">
      <div><h2 id="roundtable-title">${copy.title}</h2><strong class="roundtable-pr"></strong></div>
      <form method="dialog"><button class="soft share-close" aria-label="${copy.close}" autofocus>${icon('close')}</button></form>
    </div>
    <section class="roundtable-issues" aria-labelledby="roundtable-issues-title" hidden>
      <h3 id="roundtable-issues-title">${sceneMessages[language].linkedIssues}</h3>
      <ul></ul>
    </section>
    <div class="roundtable-room">
      <div class="roundtable-desk" aria-hidden="true"></div><span class="roundtable-card" aria-hidden="true"></span>
      <div class="roundtable-people"></div>
    </div>
    <div class="roundtable-controls">
      <button class="soft roundtable-back" aria-label="${copy.previous}">${icon('left')}</button>
      <button class="soft roundtable-play">${copy.play}</button>
      <button class="soft roundtable-forward" aria-label="${copy.next}">${icon('right')}</button>
      <select aria-label="${copy.timeline}"></select>
    </div>
    <article class="roundtable-review" aria-live="polite" aria-atomic="true"><strong></strong><time class="share-help"></time><p></p>
      <a class="text-link" target="_blank" rel="noopener noreferrer"></a></article>
    <p class="lookup-help" role="status"></p><button class="text-button roundtable-retry" hidden>${copy.retry}</button>`
  keepDialogFocus(dialog)
  document.body.append(dialog)
  const find = selector => dialog.querySelector(selector)
  const title = find('.roundtable-pr'), card = find('.roundtable-card'), seats = find('.roundtable-people')
  const controls = find('.roundtable-controls'), timeline = find('select'), play = find('.roundtable-play')
  const back = find('.roundtable-back'), forward = find('.roundtable-forward')
  const article = find('article'), heading = article.querySelector('strong'), time = article.querySelector('time')
  const body = article.querySelector('p'), link = article.querySelector('a'), status = find('[role="status"]')
  const retry = find('.roundtable-retry')
  const issues = find('.roundtable-issues'), issueList = issues.querySelector('ul')
  let session, opener, parentDialog, page, selected, cast, atlas, atlasKey, atlasJob, fetchTimer, playTimer, hasStale
  let submitted = new Map()
  const seatNodes = new Map()
  const name = person => person.login ? '@' + person.login : copy.unknown

  function pause() {
    clearInterval(playTimer)
    playTimer = undefined
    play.textContent = copy.play
    play.setAttribute('aria-pressed', 'false')
  }

  function shutdown() {
    session?.controller.abort()
    session?.unsubscribe?.()
    session = undefined
    atlasJob?.abort()
    clearTimeout(fetchTimer)
    pause()
  }

  function close() {
    shutdown()
    if (dialog.open) dialog.close()
  }

  function showIssues(record) {
    const focused = issueList.contains(document.activeElement) ? document.activeElement.href : null
    const rows = (record.issues || []).filter(validIssue).map(issue => {
      const row = document.createElement('li')
      const anchor = document.createElement('a')
      anchor.className = 'text-link'
      anchor.target = '_blank'
      anchor.rel = 'noopener noreferrer'
      anchor.href = `https://github.com/${issue.repository}/issues/${issue.number}`
      anchor.textContent = issueLabel(issue, session.snapshot.repository) + (issue.title ? ' · ' + issue.title : '')
      const action = sceneMessages[language].issueActions[issueEncounter(issue)]
      if (action) anchor.textContent += ' · ' + action
      row.append(anchor)
      return row
    })
    issueList.replaceChildren(...rows)
    issues.hidden = !rows.length
    if (focused) {
      const match = rows.find(row => row.firstElementChild.href === focused)
      const target = match?.firstElementChild || find('.share-close')
      target.focus({ preventScroll: true })
    }
  }

  function updateRecord(record) {
    if (!session || session.record.number !== record?.number || !Array.isArray(record.issues)) return
    if (sameIssues(session.record.issues, record.issues)) return
    session.record = record
    showIssues(record)
  }

  function select(index) {
    selected = index
    timeline.value = String(index)
    const event = cast.reviews[index]
    const active = event?.person || cast.author
    const visible = roundtableSeats(cast, index)
    const liveKeys = new Set(visible.map(person => person.key))
    for (const [key, button] of seatNodes) {
      if (!liveKeys.has(key)) {
        button.remove()
        seatNodes.delete(key)
      }
    }
    visible.forEach((person, i) => {
      let seat = seatNodes.get(person.key)
      if (!seat) {
        seat = document.createElement('button')
        seat.type = 'button'
        seat.className = 'roundtable-seat'
        const canvas = document.createElement('canvas')
        canvas.width = 96
        canvas.height = 112
        canvas.setAttribute('aria-hidden', 'true')
        const label = document.createElement('span')
        label.textContent = name(person)
        seat.append(canvas, label)
        seat.dataset.person = person.key
        seats.append(seat)
        seatNodes.set(person.key, seat)
      }
      seat.title = person === cast.author ? name(person) + ' · ' + copy.author : name(person)
      seat.setAttribute('aria-label', seat.title)
      seat.setAttribute('aria-pressed', String(person === active))
      const canvas = seat.firstElementChild
      if (atlas && person.login) drawPortrait(canvas, atlas.spriteFor(person.login, i, person.githubId))
      // Place the author at the left edge and seat later participants clockwise.
      const angle = Math.PI + 2 * Math.PI * i / visible.length
      const x = 50 + 34 * Math.cos(angle), y = 48 + 28 * Math.sin(angle)
      seat.style.left = x + '%'
      seat.style.top = y + '%'
      if (person === active) {
        card.style.left = (50 + 0.55 * (x - 50)) + '%'
        card.style.top = (55 + 0.55 * (y - 48)) + '%'
      }
    })
    heading.textContent = name(active) + ' · ' + (event ? copy[event.state] : copy.author)
    time.hidden = !event
    time.dateTime = event?.submittedAt || ''
    time.textContent = event ? copy.submitted + ' ' + date.format(new Date(event.submittedAt)) + ' UTC' : ''
    body.textContent = event ? event.excerpt || copy.noBody : session.record.title
    link.href = session.url + (event ? '#pullrequestreview-' + event.id : '')
    link.textContent = event ? copy.reviewSource : copy.prSource
    back.disabled = selected <= -1
    forward.disabled = selected + 1 >= cast.reviews.length
    controls.hidden = !cast.reviews.length
  }

  function refreshCast() {
    const oldId = cast?.reviews[selected]?.id
    cast = roundtableCast(session.record, submitted.values())
    const options = [new Option(copy.author + ' · ' + name(cast.author), '-1')]
    cast.reviews.forEach((review, i) => {
      options.push(new Option((i + 1) + ' · ' + name(review.person) + ' · ' + copy[review.state], String(i)))
    })
    timeline.replaceChildren(...options)
    const newIndex = oldId ? cast.reviews.findIndex(r => r.id === oldId) : selected
    select(Math.min(newIndex, cast.reviews.length - 1))

    const members = cast.people.filter(person => person.login)
    const key = JSON.stringify(members.map(({ login, githubId }) => [login, githubId]))
    if (key === atlasKey || !members.length) return
    atlasKey = key
    atlasJob?.abort()
    const job = new AbortController()
    atlasJob = job
    getAtlas(members, job.signal).then(value => {
      if (job.signal.aborted || !session || !value) return
      atlas = value
      select(selected)
    }).catch(() => {}) // The names and review history are usable without a renderer.
  }

  async function load() {
    if (!session || page === null) return
    const active = session
    retry.hidden = true
    status.textContent = copy.loading
    try {
      while (page !== null) {
        const result = await fetchReviewPage(active.snapshot, active.record.number, page, active.controller.signal)
        if (session !== active || !dialog.open) return
        if (result.pending) {
          status.textContent = result.retryAfter > 5 ? copy.wait(result.retryAfter) : copy.loading
          fetchTimer = setTimeout(load, result.retryAfter * 1000)
          return
        }
        const initial = !submitted.size
        if (result.stale) hasStale = true
        for (const review of result.reviews) submitted.set(review.id, review)
        if (initial && submitted.size) selected = 0
        refreshCast()
        page = result.nextPage
      }
      status.textContent = [submitted.size ? copy.total(submitted.size) : copy.empty, hasStale ? copy.cached : ''].filter(Boolean).join(' · ')
    } catch (error) {
      if (session !== active || !dialog.open) return
      if (error.status === 404 || error.status === 410) {
        pause()
        submitted.clear()
        selected = -1
        page = 1
        hasStale = false
        refreshCast()
      }
      status.textContent = copy.failed
      retry.hidden = false
    }
  }

  seats.addEventListener('click', event => {
    const seat = event.target.closest('button[data-person]')
    if (!seat) return
    pause()
    const matches = cast.reviews.flatMap((review, index) => review.person.key === seat.dataset.person ? [index] : [])
    select(matches.find(index => index > selected) ?? matches[0] ?? -1)
  })
  timeline.addEventListener('change', () => { pause(); select(Number(timeline.value)) })
  back.addEventListener('click', () => { pause(); select(selected - 1) })
  forward.addEventListener('click', () => { pause(); select(selected + 1) })
  play.addEventListener('click', () => {
    if (playTimer) { pause(); return }
    if (selected + 1 === cast.reviews.length) select(-1)
    play.textContent = copy.pause
    play.setAttribute('aria-pressed', 'true')
    playTimer = setInterval(() => {
      select(selected + 1)
      if (selected + 1 >= cast.reviews.length) pause()
    }, 1800)
  })
  const visibility = () => { if (document.hidden) pause() }
  document.addEventListener('visibilitychange', visibility)
  retry.addEventListener('click', load)
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    const userDismissed = Boolean(session)
    shutdown()
    if (!userDismissed) return
    let target = opener
    if (!target?.isConnected && parentDialog?.open && opener?.dataset.number) {
      // A progressive cottage refresh can replace the invoking row while this dialog is open.
      target = [...parentDialog.querySelectorAll('button[data-number]')].find(button => button.dataset.number === opener.dataset.number)
    }
    if (target?.isConnected) target.focus({ preventScroll: true })
    onDismiss?.()
  })

  return {
    open(record, snapshot, trigger = document.activeElement) {
      shutdown()
      if (!dialog.open) {
        opener = trigger
        parentDialog = opener?.closest('dialog')
      }
      session = { record, snapshot, url: 'https://github.com/' + snapshot.repository + '/pull/' + record.number, controller: new AbortController() }
      submitted = new Map()
      selected = -1
      page = 1
      hasStale = false
      cast = atlas = atlasKey = undefined
      seats.replaceChildren()
      seatNodes.clear()
      title.textContent = '#' + record.number + ' · ' + record.title
      card.textContent = '#' + record.number
      showIssues(record)
      if (!dialog.open) dialog.showModal()
      const active = session
      active.unsubscribe = subscribeMerges?.(state => {
        if (session === active && state.status === 'ready') {
          updateRecord(state.records.find(pr => pr.number === record.number))
        }
      })
      refreshCast()
      load()
    },
    updateRecord,
    close,
    dispose() {
      close()
      document.removeEventListener('visibilitychange', visibility)
      dialog.remove()
    }
  }
}
