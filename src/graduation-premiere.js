import { chronologicalMerges, createPremiereStage } from './graduation-premiere-stage.js'
import { icon } from './icons.js'
import { claimForMember } from './public-claims.js'
import { premiereMessages } from './graduation-premiere-messages.js'
import { chapterSeconds, premiereChapters } from './graduation-premiere-story.js'

export function createPremiere(host, { language = 'en', onHouse, onReview, subscribeMerges }) {
  const copy = premiereMessages[language]
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' })
  const time = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
  host.innerHTML = `
    <div class="premiere-feature" hidden>
      <div><p class="result-meta premiere-meta"></p>
        <button type="button" class="premiere-title result-link" aria-haspopup="dialog"></button></div>
      <button type="button" class="soft premiere-reviews" aria-haspopup="dialog">${copy.reviews}${icon('right', 16)}</button>
    </div>
    <canvas class="premiere-stage" width="1200" height="700" role="img" tabindex="-1" aria-label="${copy.canvas}"></canvas>
    <p class="lookup-help premiere-status" role="status"></p>
    <button type="button" class="text-button premiere-retry" hidden>${copy.retry}</button>
    <div class="premiere-player" hidden>
      <div class="premiere-controls">
        <button type="button" class="primary premiere-play"></button>
        <div class="premiere-steps">
          <button type="button" class="soft" aria-label="${copy.previous}" title="${copy.previous}">${icon('left', 16)}</button>
          <button type="button" class="soft" aria-label="${copy.next}" title="${copy.next}">${icon('right', 16)}</button>
        </div>
        <input type="range" min="0" max="1" step="0.05" value="0" aria-label="${copy.timeline}">
        <span class="result-meta premiere-count"></span>
        <select class="soft premiere-speed" aria-label="${copy.speed}" title="${copy.speed}">
          <option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option>
        </select>
      </div>
    </div>
    <details class="premiere-library" hidden>
      <summary><span>${copy.browse}</span> <small class="result-meta"></small></summary>
      <label class="handle-field"><span aria-hidden="true">#</span>
        <input type="search" aria-label="${copy.search}" placeholder="${copy.search}" autocomplete="off"></label>
      <ul class="premiere-records"></ul>
      <p class="lookup-help premiere-empty" hidden>${copy.emptySearch}</p>
    </details>`
  const get = selector => host.querySelector(selector)
  const canvas = get('canvas'), status = get('[role="status"]'), retry = get('.premiere-retry')
  const play = get('.premiere-play'), slider = get('input[type="range"]'), player = get('.premiere-player')
  const count = get('.premiere-count'), feature = get('.premiere-feature'), title = get('.premiere-title')
  const meta = get('.premiere-meta'), reviews = get('.premiere-reviews'), speed = get('.premiere-speed')
  const library = get('details'), search = get('input[type="search"]'), list = get('.premiere-records')
  const libraryCount = get('summary small'), empty = get('.premiere-empty')
  const [back, forward] = host.querySelectorAll('.premiere-steps button')
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const events = new AbortController(), options = { signal: events.signal }
  let active = false, data, key, stage, unsubscribe
  let guestJob, guestCache
  let records = [], chapters = [], chosen, ready = false, cursor = 0, currentIndex = -1
  let playing = false, frame = 0, previous

  function duration() { return (chapters.length + 1) * chapterSeconds }
  function playLabel() {
    const seconds = Math.ceil(duration() / Number(speed.value))
    if (playing) play.textContent = copy.pause
    else if (cursor >= chapters.length + 1) play.textContent = copy.replay
    else play.textContent = cursor === 0 ? copy.play(seconds) : copy.resume
  }
  function pause() {
    playing = false
    cancelAnimationFrame(frame)
    frame = 0
    previous = undefined
    playLabel()
  }

  function renderRecords() {
    const chapter = chapters[currentIndex]
    const scoped = chapter ? records.slice(chapter.start, chapter.end) : records
    const query = library.open ? search.value.trim().toLowerCase() : ''
    libraryCount.textContent = String(scoped.length)
    if (!library.open) return
    const matches = query ? records.filter(pr =>
      (`#${pr.number} ${pr.title} @${pr.author || ''}`).toLowerCase().includes(query)) : scoped
    libraryCount.textContent = String(matches.length)
    const focusedNumber = list.contains(document.activeElement) && document.activeElement.dataset.number
    const rows = matches.map(pr => {
      const li = document.createElement('li')
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.number = String(pr.number)
      button.className = 'premiere-pr'
      button.setAttribute('aria-haspopup', 'dialog')
      button.setAttribute('aria-label', `${copy.reviews} · #${pr.number} ${pr.title}`)
      button.textContent = `#${pr.number}  ${pr.title}`
      const author = document.createElement('span')
      author.className = 'result-meta'
      author.textContent = pr.author ? '@' + pr.author : ''
      button.append(author)
      li.append(button)
      return li
    })
    list.replaceChildren(...rows)
    empty.hidden = Boolean(matches.length)
    if (focusedNumber) list.querySelector(`[data-number="${focusedNumber}"]`)?.focus({ preventScroll: true })
  }

  function updateChapter() {
    const chapter = chapters[currentIndex]
    chosen = chapter ? records[chapter.featured[0]] : ready ? records.at(-1) : records[0]
    if (chosen) {
      title.textContent = `#${chosen.number}  ${chosen.title}`
      const scope = chapter ? [chapter.start, chapter.end] : [0, records.length]
      const first = new Date(records[scope[0]].mergedAt), last = new Date(records[scope[1] - 1].mergedAt)
      let dates = day.formatRange(first, last)
      if (day.format(first) === day.format(last) && time.format(first) !== time.format(last)) {
        dates += ' · ' + time.formatRange(first, last)
      }
      meta.textContent = dates + ' UTC · ' + copy.count(scope[1] - scope[0])
    }
    count.textContent = chapter ? copy.chapter(currentIndex + 1, chapters.length) : copy.finale
    slider.setAttribute('aria-valuetext', count.textContent)
    back.disabled = currentIndex <= 0
    forward.disabled = currentIndex >= chapters.length
    renderRecords()
  }

  function paint(advancing = false) {
    const index = Math.min(chapters.length, Math.floor(cursor))
    if (!advancing || !motion.matches || index !== currentIndex) stage?.draw(cursor, motion.matches)
    if (!ready || !chapters.length) return
    slider.value = String(cursor * chapterSeconds)
    if (index === currentIndex) return
    currentIndex = index
    updateChapter()
  }
  function tick(now) {
    frame = 0
    if (!active || !playing || document.hidden) { pause(); return }
    if (previous == null || now - previous >= 30) {
      const elapsed = previous == null ? 0 : now - previous
      previous = now
      cursor = Math.min(chapters.length + 1, cursor + elapsed * Number(speed.value) / (chapterSeconds * 1000))
      paint(true)
    }
    if (cursor >= chapters.length + 1) pause()
    else frame = requestAnimationFrame(tick)
  }
  function stopGuestRender() {
    guestJob?.controller.abort()
    guestJob = undefined
  }
  function updateGuestLooks() {
    if (!active || !ready || !stage) return
    const fallback = data.defaultAtlas || data.atlas
    const claimed = stage.guests.filter(member => data.claims && claimForMember(data.claims, member))
    const key = JSON.stringify(claimed.map(member => [member, claimForMember(data.claims, member)]))
    if (guestCache?.key === key && guestCache.fallback === fallback) {
      stopGuestRender()
      stage.setGuestAtlas(guestCache.atlas)
      return
    }
    if (guestJob?.key === key && guestJob.fallback === fallback) return
    stopGuestRender()
    stage.setGuestAtlas(fallback)
    guestCache = undefined
    if (!claimed.length) return
    const job = { key, fallback, controller: new AbortController() }
    guestJob = job
    import('./graduation-atlas.js').then(({ createClaimedAtlas }) =>
      createClaimedAtlas(data.assetBase, fallback, claimed, data.claims, job.controller.signal)
    ).then(atlas => {
      if (guestJob !== job) return
      guestCache = { key, fallback, atlas }
      stage.setGuestAtlas(atlas)
      paint()
    }).catch(() => {}) // The courier can still deliver the PR in the default outfit.
      .finally(() => { if (guestJob === job) guestJob = undefined })
  }
  function updateFeed(feed) {
    if (!active || !stage) return
    ready = feed.status === 'ready'
    records = chronologicalMerges(feed.records)
    chapters = ready ? premiereChapters(records) : []
    retry.hidden = feed.status !== 'error'
    player.hidden = !(ready && records.length)
    feature.hidden = library.hidden = !records.length
    stage.setRecords(ready ? records : [], chapters)
    currentIndex = -1
    if (ready) {
      slider.max = String(duration())
      cursor = Math.min(cursor, chapters.length + 1)
      updateGuestLooks()
      if (!records.length) { pause(); chosen = undefined }
      status.textContent = records.length ? '' : copy.empty
    } else {
      pause()
      stopGuestRender()
      cursor = 0
      updateChapter()
      status.textContent = feed.status === 'error' ? copy.error : feed.retryAfter >= 60 ? copy.cooldown(Math.ceil(feed.retryAfter / 60))
        : feed.status === 'pending' ? copy.pending(feed.records.length) : copy.loading
    }
    status.hidden = !status.textContent
    paint()
    playLabel()
  }
  function connect() {
    if (!active || !data || unsubscribe) return
    if (!stage) stage = createPremiereStage(canvas, data, language)
    unsubscribe = subscribeMerges(updateFeed)
  }
  function disconnect() {
    stopGuestRender()
    unsubscribe?.()
    unsubscribe = null
    pause()
  }

  play.addEventListener('click', () => {
    if (!ready || !records.length) return
    if (playing) { pause(); return }
    if (cursor >= chapters.length + 1) cursor = 0
    library.open = false
    playing = true
    playLabel()
    paint()
    frame = requestAnimationFrame(tick)
  }, options)
  function seek(value) {
    pause()
    cursor = Math.max(0, Math.min(chapters.length + 1, value))
    paint()
    playLabel()
  }
  slider.addEventListener('input', () => seek(Number(slider.value) / chapterSeconds), options)
  back.addEventListener('click', () => seek(Math.min(chapters.length, Math.floor(cursor)) - 1), options)
  forward.addEventListener('click', () => {
    const next = Math.floor(cursor) + 1
    seek(next === chapters.length ? next + 1 : next)
  }, options)
  speed.addEventListener('change', playLabel, options)
  function openReview(record, trigger) {
    if (!record) return
    pause()
    onReview(record, trigger)
  }
  reviews.addEventListener('click', () => openReview(chosen, reviews), options)
  title.addEventListener('click', () => openReview(chosen, title), options)
  library.addEventListener('toggle', () => {
    if (library.open) { pause(); renderRecords() }
  }, options)
  search.addEventListener('input', renderRecords, options)
  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-number]')
    if (button) openReview(records.find(record => record.number === Number(button.dataset.number)), button)
  }, options)
  function hit(event) {
    const bounds = canvas.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width * canvas.width
    const y = (event.clientY - bounds.top) / bounds.height * canvas.height
    return stage?.recordAt(x, y) ?? (stage?.houseAt(x, y) ? 'house' : null)
  }
  canvas.addEventListener('pointermove', event => { canvas.style.cursor = hit(event) ? 'pointer' : 'default' }, options)
  canvas.addEventListener('click', event => {
    const target = hit(event)
    if (target === 'house') {
      pause()
      onHouse()
    } else if (ready) openReview(target, canvas)
  }, options)
  retry.addEventListener('click', () => { disconnect(); connect() }, options)
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() }, options)
  motion.addEventListener('change', () => { pause(); paint() }, options)

  return {
    show(next) {
      const nextKey = JSON.stringify([next.snapshot.repository, next.snapshot.tag, next.snapshot.baseSha, next.snapshot.headSha])
      if (key === nextKey) {
        const redraw = data.atlas !== next.atlas || data.snapshot !== next.snapshot || data.logo !== next.logo
        data = next
        if (redraw) {
          // A late claim may change a costume in the middle of a shot.
          // Leave the feed, clock, and controls alone; only replace the artwork.
          stage = active ? createPremiereStage(canvas, next, language) : null
          if (stage && ready) stage.setRecords(records, chapters)
        }
        updateGuestLooks()
        paint()
        return
      }
      disconnect()
      data = next
      key = nextKey
      stage = guestCache = null
      ready = false
      records = []
      cursor = 0
      chapters = []
      chosen = undefined
      search.value = ''
      library.open = false
      feature.hidden = library.hidden = player.hidden = retry.hidden = true
      status.hidden = false
      status.textContent = copy.loading
      currentIndex = -1
      connect()
    },
    setActive(value) {
      active = value
      if (active) connect()
      else disconnect()
    },
    dispose() {
      active = false
      disconnect()
      events.abort()
      host.replaceChildren()
      stage = data = guestCache = null
      records = []
    }
  }
}
