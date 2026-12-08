import { githubId } from './github.js'

export function reviewLink(href, tag, number) {
  const url = new URL(href)
  url.searchParams.set('release', tag)
  url.searchParams.set('review', String(number))
  return url
}

export function linkedReviewNumber(url) {
  const value = url.searchParams.get('review')
  const number = Number(value)
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(number) ? number : null
}

export function roundtableCast(record, submitted) {
  const people = []
  function participant(login, rawId, missing) {
    const id = githubId(rawId)
    const handle = login?.toLowerCase()
    let person = id && people.find(p => p.githubId === id)
    person ||= handle && people.find(p => p.login?.toLowerCase() === handle && (!id || !p.githubId))
    if (!person) {
      const key = id ? 'id:' + id : handle ? 'login:' + handle : 'missing:' + missing
      person = { key, login: login || null, githubId: id }
      people.push(person)
    } else if (id && !person.githubId) {
      person.githubId = id
    }
    return person
  }
  const author = participant(record.author, record.authorId, 'missing-author')
  const reviews = [...submitted].sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt) || a.id - b.id)
    .map(review => ({ ...review, person: participant(review.login, review.githubId, 'missing-' + review.id) }))
  return { people, reviews, author }
}

// Keep the author seated and show the latest participants up to the current submission.
export function roundtableSeats(cast, index) {
  const seated = new Set()
  for (let i = index; i >= 0 && seated.size < 5; i--) {
    if (cast.reviews[i].person !== cast.author) seated.add(cast.reviews[i].person)
  }
  return [cast.author, ...[...seated].reverse()]
}

const reviewStates = new Set(['APPROVED', 'COMMENTED', 'CHANGES_REQUESTED', 'DISMISSED'])

export async function fetchReviewPage(snapshot, number, page, signal) {
  const path = '/api/graduation/releases/' + encodeURIComponent(snapshot.tag) + '/merges/' + number + '/reviews?page=' + page
  const response = await fetch(path, { cache: 'no-cache', signal: AbortSignal.any([signal, AbortSignal.timeout(75000)]) })
  const delay = Number(response.headers.get('Retry-After'))
  if (response.status === 202 || ((response.status === 429 || response.status === 503) && delay > 0)) {
    return { pending: true, retryAfter: Math.max(1, Math.min(86400, delay || 2)) }
  }
  if (!response.ok) throw Object.assign(new Error('Review page unavailable'), { status: response.status })
  const data = await response.json()
  if (data.status !== 'ready' || (data.nextPage !== null && data.nextPage !== page + 1) || !Array.isArray(data.reviews)
      || data.reviews.some(r => !Number.isSafeInteger(r?.id) || r.id <= 0 || !Number.isFinite(Date.parse(r.submittedAt))
        || !reviewStates.has(r.state) || typeof r.excerpt !== 'string' || (r.login !== null && typeof r.login !== 'string'))) {
    throw new Error('Invalid review page')
  }
  return data
}
