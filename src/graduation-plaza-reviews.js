import { fetchReviewPage } from './graduation-roundtable-data.js'

const lookupInterval = 6000

function waitForPage(milliseconds, signal) {
  return new Promise(resolve => {
    const timer = setTimeout(finish, milliseconds)
    signal.addEventListener('abort', finish, { once: true })
    function finish() {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
  })
}

// Read only for the PR currently being delivered. The cottage's review endpoint
// already verifies release membership and caches the GitHub response in D1.
export function createPlazaReviews(snapshot) {
  const cache = new Map()
  let active, nextLookup = 0, retryAt = 0

  function cancel() {
    active?.controller.abort()
    active = undefined
  }

  async function read(record, entry, signal) {
    let retried = false
    const merged = Date.parse(record.mergedAt)
    try {
      const delay = nextLookup - Date.now()
      if (delay > 0) await waitForPage(delay, signal)
      if (signal.aborted) return []
      nextLookup = Date.now() + lookupInterval
      // A large review history can continue from the saved page on the next lap.
      for (let count = 0; count < 2 && entry.page !== null; ) {
        const page = await fetchReviewPage(snapshot, record.number, entry.page, signal)
        if (signal.aborted) return []
        if (page.pending) {
          retryAt = Date.now() + page.retryAfter * 1000
          if (retried || page.retryAfter > 5 || entry.reviews.size) break
          retried = true
          await waitForPage(page.retryAfter * 1000, signal)
          if (signal.aborted) return []
          continue
        }
        for (const { id, login, githubId, submittedAt, state } of page.reviews) {
          if ((login || githubId) && Date.parse(submittedAt) <= merged) {
            entry.reviews.set(id, { id, login, githubId, submittedAt, state })
          }
        }
        entry.page = page.nextPage
        count++
        if (entry.reviews.size) break
      }
    } catch (error) {
      if (signal.aborted) return []
      if (error.status === 404 || error.status === 410) {
        entry.page = null
        entry.reviews.clear()
      } else {
        const seconds = error.status === 403 || error.status === 429 ? 60 : 10
        retryAt = Date.now() + seconds * 1000
      }
    }
    return [...entry.reviews.values()]
  }

  return {
    cancel,
    forDelivery(record) {
      if (active && active.number === record.number) return active.promise
      cancel()
      const saved = cache.get(record.number)
      const now = Date.now()
      if (!snapshot.tag || saved?.page === null || now < retryAt || (saved?.reviews.size && now < nextLookup)) {
        return Promise.resolve(saved ? [...saved.reviews.values()] : [])
      }
      const entry = saved || { reviews: new Map(), page: 1 }
      cache.set(record.number, entry)
      const job = { number: record.number, controller: new AbortController() }
      active = job
      job.promise = read(record, entry, job.controller.signal).finally(() => {
        if (active === job) active = undefined
      })
      return job.promise
    }
  }
}
