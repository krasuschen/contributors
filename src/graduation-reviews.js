import { graduationBatchSignal, graduationCooldown, graduationRequest } from './graduation-github.js'
import { getGraduationMerges } from './graduation-merges.js'
import { githubId } from './github.js'

const day = 24 * 60 * 60 * 1000
const staleWindow = 6 * day
const perPage = 100
const reviewStates = new Set(['APPROVED', 'COMMENTED', 'CHANGES_REQUESTED', 'DISMISSED'])

function submittedReview(item) {
  if (!Number.isSafeInteger(item?.id) || item.id <= 0 || !reviewStates.has(item.state)
      || !Number.isFinite(Date.parse(item.submitted_at))) return null
  const body = String(item.body_text ?? item.body ?? '').trim()
  return {
    id: item.id, login: item.user?.login || null,
    githubId: githubId(item.user?.id) ?? null,
    submittedAt: item.submitted_at, state: item.state,
    excerpt: body.length > 600 ? body.slice(0, 599) + '…' : body
  }
}

export async function getGraduationReviews(env, release, number, page, options = {}) {
  const signal = options.signal ?? graduationBatchSignal()
  const merges = await getGraduationMerges(env, release, { ...options, signal })
  if (!merges.records.some(pr => pr.number === number)) {
    return merges.status === 'ready' ? { status: 'missing' } : { status: 'pending', retryAfter: merges.retryAfter }
  }
  const repository = env.SOURCE_REPOSITORY || 'langgenius/dify'
  const db = env.DB
  const read = index => db.prepare('SELECT * FROM graduation_review_pages WHERE repository=? AND number=? AND page=?')
    .bind(repository, number, index).first()
  // Only follow pagination that GitHub actually returned for this PR.
  if (page > 1 && !(await read(page - 1))?.has_more) return { status: 'missing' }
  function current(row) {
    if (!row) return
    const now = Date.now()
    if (row.missing && row.fresh_until > now) return { status: 'missing' }
    const stale = row.fresh_until <= now
    if (row.body && (!stale || ((row.locked_until > now || options.cacheOnly) && row.fresh_until + staleWindow > now))) {
      return { status: 'ready', reviews: JSON.parse(row.body), nextPage: row.has_more ? page + 1 : null,
        ...(stale && { stale: true }),
        ...(stale && options.cacheOnly && row.locked_until <= now && { needsRefresh: true }) }
    }
    if (row.locked_until > now) {
      return { status: 'pending', retryAfter: row.owner ? 2 : Math.max(1, Math.ceil((row.locked_until - now) / 1000)) }
    }
  }
  const cached = current(await read(page))
  if (cached && !cached.needsRefresh) return cached
  if (options.cacheOnly) {
    const cooldown = await graduationCooldown(env, repository)
    return cached ? { ...cached, needsRefresh: !cooldown } : { status: 'pending', retryAfter: cooldown || 2 }
  }

  const owner = crypto.randomUUID()
  const now = Date.now()
  const lease = await db.prepare(`INSERT INTO graduation_review_pages(repository,number,page,owner,locked_until)
    VALUES(?,?,?,?,?) ON CONFLICT(repository,number,page) DO UPDATE SET owner=excluded.owner,locked_until=excluded.locked_until
    WHERE locked_until<=? AND fresh_until<=? RETURNING owner`)
    .bind(repository, number, page, owner, now + 60000, now, now).first()
  if (!lease) return current(await read(page)) || { status: 'pending', retryAfter: 2 }
  try {
    const path = 'pulls/' + number + '/reviews?per_page=' + perPage + '&page=' + page
    const get = graduationRequest(env, repository, options.fetch || fetch, signal)
    const pageData = await get(path, 'application/vnd.github-commitcomment.text+json')
    if (!Array.isArray(pageData) || pageData.length > perPage) throw new Error('Invalid GitHub review page')
    const reviews = pageData.map(submittedReview).filter(Boolean)
    const hasMore = pageData.length === perPage
    const saved = await db.prepare(`UPDATE graduation_review_pages SET body=?,has_more=?,missing=0,fresh_until=?,owner=NULL,locked_until=0
      WHERE repository=? AND number=? AND page=? AND owner=? RETURNING page`)
      .bind(JSON.stringify(reviews), Number(hasMore), Date.now() + day, repository, number, page, owner).first()
    if (!saved) return { status: 'pending', retryAfter: 2 }
    return { status: 'ready', reviews, nextPage: hasMore ? page + 1 : null }
  } catch (error) {
    if (error.status === 404 || error.status === 410) {
      // The entire PR is now unavailable. Invalidate every page and fence any old page loaders.
      await db.prepare(`UPDATE graduation_review_pages SET body=NULL,has_more=0,missing=1,fresh_until=?,owner=NULL,locked_until=0
        WHERE repository=? AND number=? AND EXISTS (SELECT 1 FROM graduation_review_pages
          WHERE repository=? AND number=? AND page=? AND owner=?) RETURNING page`)
        .bind(Date.now() + 300000, repository, number, repository, number, page, owner).first()
      return { status: 'missing' }
    }
    const temporary = !error.status || error.status === 403 || error.status === 429 || error.status >= 500
    const delay = Math.max(1, Math.min(86400, Math.ceil(error.retryAfter || 30)))
    await db.prepare(`UPDATE graduation_review_pages SET locked_until=?,owner=NULL,fresh_until=CASE WHEN ? THEN fresh_until ELSE 0 END
      WHERE repository=? AND number=? AND page=? AND owner=? RETURNING page`)
      .bind(Date.now() + delay * 1000, Number(temporary), repository, number, page, owner).first()
    if (temporary) return current(await read(page)) || { status: 'pending', retryAfter: delay }
    throw error
  }
}
