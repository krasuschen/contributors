import { addCommits, addComparisonPage, createTally, snapshotFromTally } from './graduation-compare.js'
import { graduationDataPath } from './graduation-data.js'
import { graduationBatchSignal, graduationCooldown, graduationRequest } from './graduation-github.js'
import { releasePullRequests } from './graduation-releases.js'

const day = 24 * 60 * 60 * 1000
const perPage = 100
const pagesPerRequest = 3

function sameRange(a, b) {
  return a?.tag === b.tag && a.base === b.base && a.publishedAt === b.publishedAt
}

function sameRelease(a, b) {
  return sameRange(a, b) && a.updatedAt === b.updatedAt
}

function ready(result) {
  return { status: 'ready', ...result }
}

async function readPage(get, progress, tally, shas) {
  const { baseSha, headSha, page } = progress
  const pagination = 'per_page=' + perPage + '&page=' + page
  if (baseSha) {
    const comparison = await get('compare/' + baseSha + '...' + headSha + '?' + pagination)
    return addComparisonPage(tally, comparison, sha => shas.push(sha))
  }

  // For the earliest published release include every commit reachable from the tag.
  const commits = await get('commits?sha=' + headSha + '&' + pagination)
  if (!Array.isArray(commits) || commits.length > perPage) throw new Error('Invalid GitHub commit history')
  const processed = addCommits(tally, commits, sha => shas.push(sha))
  if (commits.length === perPage) return false
  tally.totalCommits = processed
  return true
}

export async function getGraduationPhoto(env, release, { cacheOnly = false, fetch: request = fetch, signal = graduationBatchSignal() } = {}) {
  const repository = env.SOURCE_REPOSITORY || 'langgenius/dify'
  const { tag, base } = release
  const db = env.DB
  const now = Date.now()
  const row = await db.prepare('SELECT result, checked_at, locked_until, owner FROM graduation_history_photos WHERE repository=? AND tag=?')
    .bind(repository, tag).first()
  const cached = row?.result && JSON.parse(row.result)
  const compatible = sameRange(cached?.entry, release)
  const same = sameRelease(cached?.entry, release)
  if (same && row.checked_at > now - day) {
    return cacheOnly ? { ...ready(cached), verifiedAt: row.checked_at } : ready(cached)
  }
  if (cacheOnly) {
    const cooldown = await graduationCooldown(env, repository)
    if (compatible) return { ...ready(cached), verifiedAt: row.checked_at, stale: true,
      needsRefresh: row.locked_until <= now && !cooldown }
    const localDelay = row?.owner ? 0 : Math.ceil(((row?.locked_until || 0) - now) / 1000)
    const retryAfter = Math.max(2, localDelay, cooldown)
    const active = row?.owner && row.locked_until > now
    return { status: 'pending', retryAfter, ...(active && { active: true }) }
  }
  if (row?.locked_until > now) {
    if (compatible) return ready(cached)
    if (!row.owner) {
      throw Object.assign(new Error('GitHub rate limit'), { retryAfter: Math.ceil((row.locked_until - now) / 1000) })
    }
    return { status: 'pending' }
  }

  const owner = crypto.randomUUID()
  const lease = await db.prepare(`INSERT INTO graduation_history_photos(repository,tag,owner,locked_until)
    VALUES(?,?,?,?) ON CONFLICT(repository,tag) DO UPDATE SET owner=excluded.owner,locked_until=excluded.locked_until
    WHERE graduation_history_photos.locked_until<=? AND graduation_history_photos.checked_at=? RETURNING progress`)
    .bind(repository, tag, owner, now + 3 * 60 * 1000, now, row?.checked_at || 0).first()
  if (!lease) return same ? ready(cached) : { status: 'pending' }

  const get = graduationRequest(env, repository, request, signal)
  const clearSeen = () => db.prepare('DELETE FROM graduation_history_seen WHERE repository=? AND tag=?').bind(repository, tag)
  // A superseded owner fails the CHECK constraint, rolling back its entire batch.
  const save = (progress, result, retryAt = 0) => db.prepare(`UPDATE graduation_history_photos SET
    locked_until=CASE WHEN owner=? THEN ? ELSE -1 END, owner=NULL, progress=?, result=COALESCE(?,result),
    checked_at=COALESCE(?,checked_at) WHERE repository=? AND tag=?`)
    .bind(owner, retryAt, progress && JSON.stringify(progress), result && JSON.stringify(result), result && Date.now(), repository, tag)

  let progress, tally
  const writes = []
  const shas = []
  const seenWrites = () => shas.length ? [db.prepare('INSERT INTO graduation_history_seen(repository,tag,sha) SELECT ?,?,value FROM json_each(?)')
    .bind(repository, tag, JSON.stringify(shas))] : []
  const checkpoint = retryAt => {
    if (tally) progress.tally = { ...tally, contributors: [...tally.contributors.values()] }
    return db.batch([save(progress, null, retryAt), ...writes, ...seenWrites()])
  }
  const duplicate = error => String(error.message).includes('UNIQUE constraint failed: graduation_history_seen')

  try {
    progress = lease.progress && JSON.parse(lease.progress)
    const resumed = sameRelease(progress?.entry, release)
    if (!resumed) {
      progress = null
      const resolve = ref => get('commits/' + encodeURIComponent(ref), 'application/vnd.github.sha')
      const [baseSha, headSha, notes] = await Promise.all([
        base ? resolve(base) : null, resolve(tag),
        same ? null : get('releases/tags/' + encodeURIComponent(tag), 'application/vnd.github.full+json')
      ])
      if (notes && (notes.tag_name !== tag || notes.draft || notes.prerelease)) throw new Error('Release is no longer published')
      const entry = { ...release, prs: notes ? releasePullRequests(repository, notes) : cached.entry.prs }
      if (lease.progress) writes.push(clearSeen())

      // Previously published editions may have been cached by the original five-photo Worker.
      let previous = cached?.snapshot
      if (!previous && baseSha) {
        const old = await db.prepare('SELECT body FROM graduation_photo_assets WHERE repository=? AND path=? AND generation IS NOT NULL')
          .bind(repository, graduationDataPath(tag, baseSha, headSha)).first()
        if (old) previous = JSON.parse(old.body)
      }
      if (previous?.repository === repository && previous.tag === tag && previous.base === base &&
          previous.baseSha === baseSha && previous.headSha === headSha) {
        const result = { entry, snapshot: previous }
        await db.batch([save(null, result), ...writes])
        return ready(result)
      }
      progress = { entry, baseSha, headSha, page: 1 }
    }

    tally = createTally(progress.tally)
    let complete = false
    for (let i = 0; i < pagesPerRequest && !complete; i++) {
      complete = await readPage(get, progress, tally, shas)
      progress.page++
    }
    if (complete) {
      // Finished photos only need to verify new SHAs against the checkpoint.
      // Inserting and deleting the final batch would bill two writes per SHA.
      const repeated = new Set(shas).size !== shas.length || (resumed && shas.length && await db.prepare(
        `SELECT 1 FROM json_each(?) AS page
         JOIN graduation_history_seen AS seen ON seen.repository=? AND seen.tag=? AND seen.sha=page.value LIMIT 1`
      ).bind(JSON.stringify(shas), repository, tag).first())
      if (repeated) throw Object.assign(new Error('Repeated release commit'), { restart: true })
      const snapshot = snapshotFromTally(repository, { ...progress.entry, baseSha: progress.baseSha, headSha: progress.headSha }, tally)
      const result = { entry: progress.entry, snapshot }
      await db.batch([save(null, result), clearSeen()])
      return ready(result)
    }
    await checkpoint()
    return { status: 'pending' }
  } catch (error) {
    const retryAt = error.retryAfter ? Date.now() + error.retryAfter * 1000 : 0
    if (error.restart || duplicate(error)) {
      await db.batch([save(null, null), clearSeen()])
    } else if (retryAt && progress) {
      try {
        await checkpoint(retryAt)
      } catch (failure) {
        if (!duplicate(failure)) throw failure
        await db.batch([save(null, null, retryAt), clearSeen()])
      }
    } else {
      await db.prepare('UPDATE graduation_history_photos SET locked_until=?,owner=NULL WHERE repository=? AND tag=? AND owner=?')
        .bind(retryAt, repository, tag, owner).run()
    }
    if (compatible && !error.restart) return ready(cached)
    throw error
  }
}
