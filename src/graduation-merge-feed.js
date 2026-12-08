import { buildDemoMerges, demoCrowdCount } from './graduation-demo.js'
import { githubId } from './github.js'

function compareMergeTime(a, b) {
  return Date.parse(a.mergedAt) - Date.parse(b.mergedAt) || a.number - b.number
}

export function chronologicalMerges(records) {
  return [...records].sort(compareMergeTime)
}

// A renamed GitHub account keeps its ID. Older records can still match a unique handle.
export function findMergeAuthor(record, byId, byLogin, memberId) {
  if (!record) return null
  const named = typeof record.author === 'string' ? byLogin.get(record.author.toLowerCase()) : null
  const id = githubId(record.authorId)
  if (!id) return named ?? null
  return byId.get(id) ?? (named != null && !githubId(memberId(named)) ? named : null)
}

// Use the same roster identity and release chronology for deliveries and the photo.
export function createMergeRoster(contributors) {
  const byId = new Map(), byLogin = new Map()
  const memberId = index => contributors[index].githubId
  contributors.forEach((person, index) => {
    const login = person.login.toLowerCase(), id = githubId(person.githubId)
    byLogin.set(login, byLogin.has(login) ? null : index)
    if (id) byId.set(id, index)
  })
  const authorIndex = record => findMergeAuthor(record, byId, byLogin, memberId)

  function ordered(records) {
    const known = new Map()
    for (const record of records) {
      if (Number.isSafeInteger(record?.number) && record.number > 0 && Number.isFinite(Date.parse(record.mergedAt))) {
        known.set(record.number, record)
      }
    }
    const result = []
    for (const record of chronologicalMerges(known.values())) {
      const index = authorIndex(record)
      if (index != null) result.push({ record, index, time: Date.parse(record.mergedAt) })
    }
    return result
  }
  return { authorIndex, ordered }
}

export function photoPRsByMember(contributors, records) {
  const byMember = contributors.map(() => [])
  const newestFirst = createMergeRoster(contributors).ordered(records).reverse()
  for (const { record, index } of newestFirst) {
    if (byMember[index].length < 2) byMember[index].push(record)
  }
  return byMember
}

// All release views share one request and polling timer for merged PRs.
export function createMergeFeed() {
  const listeners = new Set()
  let release, revision, request, timer, progress, resumeAt = 0
  let state = { status: 'loading', records: [] }

  function publish(next) {
    state = next
    for (const listen of [...listeners]) listen(state)
  }

  function stop() {
    clearTimeout(timer)
    timer = undefined
    request?.abort()
    request = undefined
  }

  function schedule() {
    if (!release || !listeners.size || request || timer || state.status === 'ready') return
    const remaining = resumeAt - Date.now()
    if (remaining > 0) {
      timer = setTimeout(() => { timer = undefined; schedule() }, remaining)
    } else {
      load()
    }
  }

  async function load() {
    if (demoCrowdCount()) {
      publish(buildDemoMerges(release))
      return
    }
    const job = new AbortController()
    request = job
    try {
      const response = await fetch('/api/graduation/releases/' + encodeURIComponent(release.tag) + '/merges', {
        cache: 'no-cache',
        headers: progress ? { 'If-Release-Progress': progress } : {},
        signal: AbortSignal.any([job.signal, AbortSignal.timeout(75000)])
      })
      if (request !== job) return
      const wait = Math.min(3600, Math.max(0, Number(response.headers.get('Retry-After')) || 0))
      let next
      if (response.status === 503 && wait) {
        next = { status: 'pending', records: state.records, retryAfter: wait }
      } else {
        if (!response.ok) throw new Error('Merge records unavailable')
        const data = await response.json()
        if (request !== job) return
        const token = response.headers.get('X-Release-Progress')
        if (data?.unchanged === true && data.status === 'pending' && progress && token === progress) {
          next = { status: 'pending', records: state.records, retryAfter: wait }
        } else {
          if (!['pending', 'ready'].includes(data?.status) || !Array.isArray(data.records) ||
          data.records.some(pr => !Number.isSafeInteger(pr?.number) || pr.number <= 0 ||
            pr.url !== `https://github.com/${release.repository}/pull/${pr.number}` ||
            typeof pr.title !== 'string' || !Number.isFinite(Date.parse(pr.mergedAt)))) {
            throw new Error('Invalid merge record')
          }
          const verified = new Map((data.status === 'pending' ? state.records : []).map(pr => [pr.number, pr]))
          for (const pr of data.records) verified.set(pr.number, pr)
          const records = [...verified.values()].sort((a, b) => compareMergeTime(b, a))
          next = { status: data.status, records, retryAfter: wait }
          progress = data.status === 'pending' ? token : null
        }
      }
      resumeAt = next.status === 'pending' ? Date.now() + (wait || 3) * 1000 : 0
      if (next.records !== state.records || next.retryAfter !== state.retryAfter || next.status !== state.status) publish(next)
    } catch {
      if (request === job) publish({ status: 'error', records: state.records })
    } finally {
      if (request === job) {
        request = undefined
        if (state.status === 'pending') schedule()
      }
    }
  }

  return {
    setRelease(next, updatedAt) {
      const key = next && JSON.stringify([next.repository, next.tag, next.baseSha, next.headSha, updatedAt])
      if (revision === key) return
      stop()
      release = next
      revision = key
      progress = null
      resumeAt = 0
      publish({ status: 'loading', records: [] })
      schedule()
    },
    subscribe(listen) {
      listeners.add(listen)
      listen(state)
      schedule()
      return () => {
        listeners.delete(listen)
        if (!listeners.size) stop()
      }
    },
    retry() {
      if (state.status === 'error' || state.status === 'pending') schedule()
    }
  }
}
