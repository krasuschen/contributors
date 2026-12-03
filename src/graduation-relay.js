import { versionLabel } from './graduation-data.js'
import { relayMessages } from './graduation-relay-messages.js'
import { createRelayStage, pairRelayMembers, relayDefaultTag } from './graduation-relay-stage.js'

export function createRelay(host, { language, loadSnapshot, onMember }) {
  const copy = relayMessages[language]
  host.innerHTML = `
    <div class="relay-options">
      <label class="relay-field result-meta">${copy.from}
        <span class="languages"><select data-from></select><i aria-hidden="true"></i></span>
      </label>
      <p class="lookup-help" data-status role="status"></p>
      <button type="button" class="text-button" data-retry hidden>${copy.retry}</button>
      <div class="relay-details" hidden>
        <label class="relay-field result-meta">${copy.contributor}
          <span class="languages"><select data-person></select><i aria-hidden="true"></i></span>
        </label>
        <output class="result-meta"></output>
      </div>
    </div>
    <div data-photo hidden>
      <canvas aria-label="${copy.canvas}">${copy.canvas}</canvas>
      <div class="relay-timeline">
        <button type="button" class="soft" data-play></button>
        <div><input type="range" aria-label="${copy.scrub}" min="0" max="1000" value="0">
          <div class="relay-tags result-meta"><span></span><span></span></div>
        </div>
      </div>
    </div>`
  const get = selector => host.querySelector(selector)
  const origin = get('[data-from]'), people = get('[data-person]'), detail = get('output')
  const details = get('.relay-details')
  const canvas = get('canvas'), photo = get('[data-photo]'), scrub = get('input'), play = get('[data-play]')
  const retry = get('[data-retry]'), status = get('[data-status]')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const listeners = new AbortController()
  const listen = (node, type, listener) => node.addEventListener(type, listener, { signal: listeners.signal })
  let context, job, starting, startingRevision, stage, active = false, selected = -1, rosterIndex = 0
  let frame = 0, fraction = 0, restore

  function pause() {
    cancelAnimationFrame(frame)
    frame = 0
    play.textContent = reduced.matches ? copy.swap : copy.play
  }

  function paint(value) {
    fraction = Math.max(0, Math.min(1, value))
    scrub.value = String(Math.round(fraction * 1000))
    scrub.setAttribute('aria-valuetext', Math.round(fraction * 100) + '%')
    stage?.paint(fraction, selected, reduced.matches)
  }

  function selectPair(index, notify = false) {
    const pair = stage?.pairs[index]
    if (!pair) return
    selected = index
    people.value = String(index)
    const describe = (tag, seat) => versionLabel(tag) + ' · ' + copy.commits(seat?.person.count ?? 0)
    detail.textContent = describe(starting.tag, pair.from) + '  →  ' + describe(context.snapshot.tag, pair.to)
    if (pair.to) {
      rosterIndex = pair.to.index
      if (notify) onMember?.(pair.to.index)
    }
    paint(fraction)
  }

  function togglePlayback() {
    if (frame) return pause()
    if (!stage) return
    if (reduced.matches) return paint(fraction < 1 ? 1 : 0)
    if (fraction === 1) paint(0)
    play.textContent = copy.pause
    const start = performance.now() - fraction * 4600
    function tick(time) {
      paint((time - start) / 4600)
      if (fraction === 1) pause()
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }

  function stopLoad() {
    job?.abort()
    job = null
  }

  async function load() {
    stopLoad()
    pause()
    if (!active || !context) return
    const { snapshot, releases, defaultAtlas, atlas, claims, assetBase, logo } = context
    const entry = releases.find(item => item.tag === origin.value)
    stage = undefined
    photo.hidden = details.hidden = true
    retry.hidden = true
    if (!entry) {
      status.textContent = copy.solo
      return
    }
    const request = new AbortController()
    job = request
    status.textContent = copy.loading
    try {
      const revision = JSON.stringify([snapshot.repository, entry.tag, entry.base, entry.updatedAt])
      if (startingRevision !== revision) {
        const result = await loadSnapshot(entry, snapshot.repository, request.signal, seconds => {
          if (!request.signal.aborted) status.textContent = seconds ? copy.cooldown(Math.ceil(seconds / 60)) : copy.counting
        })
        request.signal.throwIfAborted()
        starting = result.snapshot
        startingRevision = revision
      }
      const matches = pairRelayMembers(starting.contributors, snapshot.contributors)
      const comparisonOnly = matches.filter(pair => pair.to === undefined).map(pair => starting.contributors[pair.from])
      // Returning contributors already have their current published outfits in the destination atlas.
      const { createClaimedAtlas } = await import('./graduation-atlas.js')
      const olderAtlas = await createClaimedAtlas(assetBase, defaultAtlas, comparisonOnly, claims, request.signal)
      request.signal.throwIfAborted()
      const from = versionLabel(starting.tag), to = versionLabel(snapshot.tag)
      stage = createRelayStage(canvas, starting, olderAtlas, snapshot, atlas, logo, language, from + '  →  ' + to, matches)
      const both = matches.filter(pair => pair.from !== undefined && pair.to !== undefined).length
      status.textContent = matches.length
        ? copy.status(both, starting.contributors.length - both, snapshot.contributors.length - both) : copy.empty
      get('.relay-tags span:first-child').textContent = from
      get('.relay-tags span:last-child').textContent = to
      const options = stage.pairs.map(({ from, to }, index) => {
        const person = (to ?? from).person
        const renamed = from && to && from.person.login.toLowerCase() !== person.login.toLowerCase()
        const label = renamed ? '@' + from.person.login + ' → @' + person.login : '@' + person.login
        return new Option(label, String(index))
      })
      people.replaceChildren(...options)
      selected = -1
      fraction = restore?.fraction ?? 0
      const index = restore?.from != null
        ? stage.pairs.findIndex(pair => pair.from?.index === restore.from)
        : stage.pairs.findIndex(pair => pair.to?.index === rosterIndex)
      if (matches.length) selectPair(Math.max(index, 0))
      else paint(0)
      details.hidden = !matches.length
      scrub.disabled = play.disabled = !matches.length
      photo.hidden = false
      if (restore?.playing && !document.hidden && !reduced.matches) togglePlayback()
      restore = undefined
    } catch {
      if (request.signal.aborted) return
      status.textContent = copy.failed
      retry.hidden = false
    } finally {
      if (job === request) job = null
    }
  }

  listen(origin, 'change', () => { restore = undefined; load() })
  listen(retry, 'click', load)
  listen(people, 'change', () => selectPair(Number(people.value), true))
  listen(play, 'click', togglePlayback)
  listen(scrub, 'input', () => { pause(); paint(Number(scrub.value) / 1000) })
  listen(canvas, 'click', event => {
    if (!stage) return
    const bounds = canvas.getBoundingClientRect()
    const index = stage.hit((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height)
    if (index >= 0) selectPair(index, true)
  })
  listen(reduced, 'change', () => { pause(); paint(fraction) })
  listen(document, 'visibilitychange', () => { if (document.hidden) pause() })
  pause()

  return {
    show(next) {
      const same = context?.snapshot.tag === next.snapshot.tag && context?.snapshot.repository === next.snapshot.repository
      const candidates = next.releases.filter(entry => entry.tag !== next.snapshot.tag)
      const chosen = same && candidates.some(entry => entry.tag === origin.value)
        ? origin.value : relayDefaultTag(next.releases, next.snapshot)
      const previousOrigin = context?.releases.find(entry => entry.tag === origin.value)
      const nextOrigin = candidates.find(entry => entry.tag === chosen)
      const samePair = same && previousOrigin?.tag === nextOrigin?.tag &&
        previousOrigin?.base === nextOrigin?.base && previousOrigin?.updatedAt === nextOrigin?.updatedAt &&
        context.snapshot.headSha === next.snapshot.headSha && context.snapshot.baseSha === next.snapshot.baseSha
      const redraw = !samePair || context.atlas !== next.atlas || context.claims !== next.claims
      if (redraw) {
        if (!samePair) restore = undefined
        else if (stage) {
          const pair = stage.pairs[selected]
          restore = { fraction, from: pair?.to ? undefined : pair?.from?.index, playing: Boolean(frame) }
        }
        stopLoad()
        pause()
        stage = undefined
      }
      if (!same) {
        starting = null
        startingRevision = undefined
        rosterIndex = 0
      }
      context = next
      origin.replaceChildren(...candidates.map(entry => new Option(versionLabel(entry.tag), entry.tag)))
      origin.value = chosen ?? ''
      origin.disabled = !candidates.length
      if (active && redraw) load()
    },
    setActive(value) {
      if (active === value) return
      active = value
      if (active && !stage) load()
      if (!active) {
        if (restore) restore.playing = false
        pause()
        stopLoad()
      }
    },
    select(index) {
      rosterIndex = index
      const found = stage?.pairs.findIndex(pair => pair.to?.index === index)
      if (found >= 0 && selected !== found) selectPair(found)
    },
    dispose() {
      active = false
      pause()
      stopLoad()
      listeners.abort()
      context = starting = stage = undefined
      host.replaceChildren()
    }
  }
}
