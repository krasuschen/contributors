import { chronologicalMerges, createPremiereStage } from './graduation-premiere-stage.js'
import { icon } from './icons.js'
import { claimForMember } from './public-claims.js'
import { createClaimedAtlas } from './graduation-atlas.js'

const messages = {
  en: {
    canvas: 'Release premiere', play: 'Play', pause: 'Pause', replay: 'Play again', timeline: 'Merge timeline',
    reviews: 'Review roundtable', retry: 'Retry', finale: 'Class photo', previous: 'Previous merge', next: 'Next merge', speed: 'Playback speed',
    loading: 'Checking the merged PRs for this release…', pending: n => `Verified ${n} PRs. Preparing the complete timeline…`,
    cooldown: m => `GitHub is busy. Checking again in ${m} min.`,
    empty: 'This release has no verified merged PRs.', error: 'Couldn’t load the merge timeline.'
  },
  'zh-CN': {
    canvas: '版本首映', play: '播放', pause: '暂停', replay: '重播', timeline: '合并时间轴',
    reviews: '评审圆桌', retry: '重试', finale: '版本合影', previous: '上一条合并', next: '下一条合并', speed: '播放速度',
    loading: '正在核对本版合并的 PR…', pending: n => `已核实 ${n} 个 PR，正在准备完整时间轴…`,
    cooldown: m => `GitHub 暂时限流，约 ${m} 分钟后再次检查。`,
    empty: '此版本没有已核实的合并 PR。', error: '未能加载合并时间轴。'
  },
  ja: {
    canvas: 'リリース上映', play: '再生', pause: '一時停止', replay: 'もう一度再生', timeline: 'マージのタイムライン',
    reviews: 'レビュー円卓', retry: '再試行', finale: '集合写真', previous: '前のマージ', next: '次のマージ', speed: '再生速度',
    loading: 'このリリースでマージされた PR を確認中…', pending: n => `${n} 件の PR を確認しました。タイムラインを準備しています…`,
    cooldown: m => `GitHub の制限により、約 ${m} 分後に再確認します。`,
    empty: 'このリリースには確認済みのマージ PR がありません。', error: 'マージのタイムラインを読み込めませんでした。'
  }
}

export function createPremiere(host, { language = 'en', onReview, subscribeMerges }) {
  const copy = messages[language]
  const formatter = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
  host.innerHTML = `
    <canvas class="premiere-stage" width="1200" height="700" role="img" aria-label="${copy.canvas}"></canvas>
    <p class="lookup-help premiere-status" role="status"></p>
    <button type="button" class="text-button premiere-retry" hidden>${copy.retry}</button>
    <div class="premiere-player" hidden>
      <div class="premiere-controls">
        <button type="button" class="primary premiere-play">${copy.play}</button>
        <div class="premiere-steps">
          <button type="button" class="soft" aria-label="${copy.previous}" title="${copy.previous}">${icon('left', 16)}</button>
          <button type="button" class="soft" aria-label="${copy.next}" title="${copy.next}">${icon('right', 16)}</button>
        </div>
        <input type="range" min="0" max="1" step="1" value="0" aria-label="${copy.timeline}">
        <span class="result-meta premiere-count"></span>
        <select class="soft premiere-speed" aria-label="${copy.speed}" title="${copy.speed}">
          <option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option>
        </select>
      </div>
      <div class="premiere-entry">
        <div><a class="result-link" target="_blank" rel="noopener noreferrer"></a>
        <p class="share-help premiere-meta"></p></div>
        <button type="button" class="soft premiere-reviews">${copy.reviews}</button>
      </div>
    </div>`
  const get = selector => host.querySelector(selector)
  const canvas = get('canvas'), status = get('[role="status"]'), retry = get('.premiere-retry')
  const play = get('.premiere-play'), slider = get('input'), player = get('.premiere-player')
  const count = get('.premiere-count'), entry = get('.premiere-entry'), link = get('a')
  const meta = get('.premiere-meta'), reviews = get('.premiere-reviews'), speed = get('.premiere-speed')
  const [back, forward] = host.querySelectorAll('.premiere-steps button')
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const events = new AbortController(), options = { signal: events.signal }
  let active = false, data, key, stage, unsubscribe
  let guestJob, guestCache
  let records = [], ready = false, cursor = 0, currentIndex = -1
  let playing = false, frame = 0, previous = 0

  function playLabel() {
    play.textContent = playing ? copy.pause : cursor >= records.length + 1 ? copy.replay : copy.play
  }
  function pause() {
    playing = false
    cancelAnimationFrame(frame)
    frame = previous = 0
    playLabel()
  }
  function paint() {
    stage?.draw(cursor, motion.matches)
    const n = records.length, index = Math.floor(cursor)
    if (!ready || !n || currentIndex === index) return
    currentIndex = index
    const record = records[index]
    slider.value = String(index)
    back.disabled = index === 0
    forward.disabled = !record
    count.textContent = record ? `${index + 1} / ${n}` : copy.finale
    slider.setAttribute('aria-valuetext', record ? `${index + 1} / ${n} · #${record.number}` : copy.finale)
    entry.hidden = !record
    if (record) {
      link.href = record.url
      link.textContent = '#' + record.number + ' ' + record.title
      meta.textContent = [record.author && '@' + record.author, formatter.format(new Date(record.mergedAt)) + ' UTC'].filter(Boolean).join(' · ')
    }
  }
  function tick(now) {
    frame = 0
    if (!active || !playing || document.hidden) { pause(); return }
    if (!previous || now - previous >= 30) {
      const elapsed = previous ? Math.min(150, now - previous) : 0
      previous = now
      const shotDuration = cursor < records.length ? Math.max(900, Math.min(2700, 55000 / records.length)) : 2200
      cursor = Math.min(records.length + 1, cursor + elapsed * Number(speed.value) / shotDuration)
      if (!motion.matches || Math.floor(cursor) !== currentIndex) paint()
    }
    if (cursor === records.length + 1) pause()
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
    createClaimedAtlas(data.assetBase, fallback, claimed, data.claims, job.controller.signal).then(atlas => {
      if (guestJob !== job) return
      guestCache = { key, fallback, atlas }
      stage.setGuestAtlas(atlas)
      paint()
    }).catch(() => {}) // The courier can still deliver the PR in the default outfit.
      .finally(() => { if (guestJob === job) guestJob = undefined })
  }
  function updateFeed(feed) {
    if (!active || !stage) return
    const wasReady = ready
    ready = feed.status === 'ready'
    retry.hidden = feed.status !== 'error'
    player.hidden = !(ready && feed.records.length)
    if (ready) {
      records = chronologicalMerges(feed.records)
      slider.max = String(records.length + 1)
      cursor = Math.min(cursor, records.length + 1)
      currentIndex = -1
      stage.setRecords(records)
      updateGuestLooks()
      status.textContent = records.length ? '' : copy.empty
    } else {
      pause()
      stopGuestRender()
      if (wasReady) {
        records = []
        cursor = 0
        stage.setRecords(records)
      }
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
    if (cursor >= records.length + 1) cursor = 0
    playing = true
    playLabel()
    paint()
    frame = requestAnimationFrame(tick)
  }, options)
  function seek(value) {
    pause()
    cursor = Math.max(0, Math.min(records.length + 1, value))
    paint()
    playLabel()
  }
  slider.addEventListener('input', () => seek(Number(slider.value)), options)
  back.addEventListener('click', () => seek(Math.min(records.length, Math.floor(cursor)) - 1), options)
  forward.addEventListener('click', () => {
    const next = Math.floor(cursor) + 1
    seek(next === records.length ? next + 1 : next)
  }, options)
  reviews.addEventListener('click', () => {
    pause()
    const record = records[Math.floor(cursor)]
    if (record) onReview(record, reviews)
  }, options)
  function hit(event) {
    const bounds = canvas.getBoundingClientRect()
    return stage?.recordAt((event.clientX - bounds.left) / bounds.width * canvas.width,
      (event.clientY - bounds.top) / bounds.height * canvas.height)
  }
  canvas.addEventListener('pointermove', event => { canvas.style.cursor = hit(event) ? 'pointer' : 'default' }, options)
  canvas.addEventListener('click', event => {
    const record = hit(event)
    if (record && ready) {
      pause()
      window.open(record.url, '_blank', 'noopener,noreferrer')
    }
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
          if (stage && ready) stage.setRecords(records)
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
      player.hidden = retry.hidden = true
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
