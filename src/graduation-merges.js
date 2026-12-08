import { githubId } from './github.js'
import { graduationBatchSignal, graduationCooldown, graduationRequest } from './graduation-github.js'
import { getGraduationPhoto } from './graduation-history.js'
import { referencedIssues } from './graduation-issue-references.js'

const perPage = 100
const pullMedia = 'application/vnd.github.full+json'
const shaPattern = /^[a-f0-9]{40}$/

function response(status, records, retryAfter = 2) {
  const sorted = records.slice().sort((a, b) => b.mergedAt.localeCompare(a.mergedAt) || b.number - a.number)
  return status === 'pending' ? { status, records: sorted, retryAfter } : { status, records: sorted }
}

function newWork(entry) {
  return { page: 1, shas: [], numbers: entry.prs.map(pr => pr.number), pages: [], firstLook: true }
}

async function collectRange(get, work, snapshot) {
  const { baseSha, headSha, totalCommits } = snapshot
  const query = 'per_page=' + perPage + '&page=' + work.page
  const items = baseSha ? await get('compare/' + baseSha + '...' + headSha + '?' + query)
    : await get('commits?sha=' + headSha + '&' + query)
  const commits = baseSha ? items.commits : items
  if (!Array.isArray(commits) || (baseSha && items.total_commits !== totalCommits)) throw new Error('Invalid release comparison')
  const known = new Set(work.shas)
  const candidates = new Set(work.numbers)
  for (const { sha, commit } of commits) {
    if (!shaPattern.test(sha) || known.has(sha)) throw new Error('Invalid or repeated release commit')
    known.add(sha)
    const subject = (commit?.message || '').split('\n', 1)[0]
    const match = /^Merge pull request #(\d+)\b|\(#(\d+)\)\s*$/i.exec(subject)
    if (match) candidates.add(Number(match[1] || match[2]))
  }
  if (known.size > totalCommits || (!commits.length && known.size !== totalCommits)) throw new Error('Incomplete release comparison')
  work.shas = [...known]
  work.numbers = [...candidates]
  work.page = known.size === totalCommits ? 0 : work.page + 1
}

// Pull numbers share a sequence with issues. Seek into the chronologically ordered
// PR list for clusters of numbers, reading up to 100 full PRs with one API call.
function clusteredPage(work) {
  if (work.numbers.length < 6) return null
  const numbers = work.numbers.slice().sort((a, b) => a - b)
  let start = 0, count = 0, target
  for (let end = 0; end < numbers.length; end++) {
    while (numbers[end] - numbers[start] > 200) start++
    if (end - start + 1 > count) {
      count = end - start + 1
      target = numbers[Math.floor((start + end) / 2)]
    }
  }
  if (count < 6) return null
  let lower = 1, upper = Math.ceil(target / perPage)
  for (const { page, first, last } of work.pages) {
    if (!first || target < first) upper = Math.min(upper, page - 1)
    else if (target > last) {
      lower = Math.max(lower, page + 1)
      upper = Math.min(upper, page + Math.ceil((target - last) / perPage))
    }
  }
  const page = Math.floor((lower + upper) / 2)
  return lower <= upper && !work.pages.some(seen => seen.page === page) ? page : null
}

function recordMerges(pulls, repository, range, records) {
  for (const pr of pulls) {
    if (!range.has(pr.merge_commit_sha) || !Number.isFinite(Date.parse(pr.merged_at)) ||
        pr.base?.repo?.full_name?.toLowerCase() !== repository.toLowerCase() || !Number.isSafeInteger(pr.number) ||
        pr.number <= 0 || !pr.title) continue
    const references = referencedIssues(pr, repository) ?? records.get(pr.number)?.referencedIssues
    records.set(pr.number, {
      number: pr.number, title: pr.title, author: pr.user?.login || null,
      ...(githubId(pr.user?.id) && { authorId: githubId(pr.user.id) }),
      mergedAt: pr.merged_at, mergeSha: pr.merge_commit_sha,
      ...(references && { referencedIssues: references }),
      url: 'https://github.com/' + repository + '/pull/' + pr.number
    })
  }
}

function unmatchedCommits(work, records) {
  const found = new Set([...records.values()].map(pr => pr.mergeSha))
  return work.shas.filter(sha => !found.has(sha)).map(sha => ({ sha, page: 1 }))
}

async function nextBatch(get, work, repository, records) {
  const range = new Set(work.shas)
  const page = !work.firstLook && clusteredPage(work)
  if (page) {
    const pulls = await get('pulls?state=all&sort=created&direction=asc&per_page=' + perPage + '&page=' + page, pullMedia)
    const oldest = pulls[0]?.number, newest = pulls.at(-1)?.number
    work.pages.push({ page, first: oldest || null, last: newest || null })
    const listed = new Set(pulls.map(pr => pr.number))
    work.numbers = work.numbers.filter(number => !listed.has(number) && (!oldest || number < oldest || number > newest))
    recordMerges(pulls, repository, range, records)
    return
  }
  if (work.numbers.length) {
    // A first small batch returns real rows quickly while the rest of a large room fills.
    const batch = work.numbers.slice(-3)
    const results = await Promise.allSettled(batch.map(number => get('pulls/' + number, pullMedia)))
    let failure
    for (const [index, result] of results.entries()) {
      if (result.status === 'fulfilled') recordMerges([result.value], repository, range, records)
      else if (result.reason.status !== 404 && result.reason.status !== 410) {
        failure = result.reason
        continue
      }
      work.numbers = work.numbers.filter(number => number !== batch[index])
    }
    work.firstLook = false
    if (failure) throw failure
    return
  }

  // A PR can be rebased or merged with a custom commit message and never appear
  // in release notes. Ask GitHub about the remaining commits in the pinned range.
  work.associations ??= unmatchedCommits(work, records)
  const batch = work.associations.slice(0, 3)
  const results = await Promise.allSettled(batch.map(({ sha, page }) =>
    get('commits/' + sha + '/pulls?per_page=' + perPage + '&page=' + page, pullMedia)))
  let failure
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected') {
      failure = result.reason
      continue
    }
    const cursor = batch[index]
    recordMerges(result.value, repository, range, records)
    if (result.value.length === perPage) cursor.page++
    else work.associations = work.associations.filter(item => item !== cursor)
  }
  if (failure) throw failure
}

function mergeRevision({ entry, snapshot }) {
  return JSON.stringify([snapshot.baseSha, snapshot.headSha, entry.updatedAt])
}

export async function getGraduationMembership(env, release, number, options) {
  const photo = options.photo ?? await getGraduationPhoto(env, release, options)
  if (photo.status !== 'ready') return { status: 'pending', retryAfter: photo.retryAfter }
  const { repository, tag } = photo.snapshot
  const row = await env.DB.prepare(`SELECT work IS NULL AS complete, owner, locked_until,
    CASE WHEN work IS NULL AND EXISTS (SELECT 1 FROM graduation_merge_members
        WHERE repository=?1 AND tag=?2 AND number=0 AND revision=?3)
      THEN EXISTS (SELECT 1 FROM graduation_merge_members
        WHERE repository=?1 AND tag=?2 AND number=?4 AND revision=?3)
      ELSE EXISTS (SELECT 1 FROM json_each(records) AS pr WHERE pr.value ->> '$.number' = ?4)
    END AS member FROM graduation_merge_history WHERE repository=?1 AND tag=?2 AND revision=?3`)
    .bind(repository, tag, mergeRevision(photo), number).first()
  if (row?.member) return { status: 'ready' }
  if (row?.complete) return { status: 'missing' }
  const active = Boolean(row?.owner && row.locked_until > Date.now())
  const localDelay = row?.owner ? 0 : Math.ceil(((row?.locked_until || 0) - Date.now()) / 1000)
  const cooldown = await graduationCooldown(env, repository)
  return { status: 'pending', retryAfter: Math.max(2, localDelay, cooldown), active }
}

export async function getGraduationMerges(env, release, options = {}) {
  // The photo and room must share exactly the same immutable SHA boundaries.
  const signal = options.signal ?? graduationBatchSignal()
  const photo = options.photo ?? await getGraduationPhoto(env, release, { ...options, signal })
  if (photo.status !== 'ready') return response('pending', [], photo.retryAfter)
  const { entry, snapshot } = photo
  const { repository, tag } = snapshot
  const revision = mergeRevision(photo)
  const db = env.DB
  const read = db.prepare(`SELECT revision, work IS NOT NULL AS unfinished, records, owner, locked_until
     FROM graduation_merge_history WHERE repository=? AND tag=?`).bind(repository, tag)
  const cached = await read.first()
  const same = cached?.revision === revision
  if (same && !cached.unfinished) return response('ready', JSON.parse(cached.records))
  const now = Date.now()
  if (options.cacheOnly) {
    const localDelay = cached?.owner ? 0 : Math.ceil(((cached?.locked_until || 0) - now) / 1000)
    const delay = Math.max(2, localDelay, await graduationCooldown(env, repository))
    const active = cached?.owner && cached.locked_until > now
    return { ...response('pending', same ? JSON.parse(cached.records) : [], delay), ...(active && { active: true }) }
  }
  if (cached?.locked_until > now) {
    const delay = cached.owner ? 2 : Math.ceil((cached.locked_until - now) / 1000)
    return response('pending', same ? JSON.parse(cached.records) : [], delay)
  }
  const owner = crypto.randomUUID()
  const row = await db.prepare(`INSERT INTO graduation_merge_history(repository,tag,owner,locked_until) VALUES(?,?,?,?)
    ON CONFLICT(repository,tag) DO UPDATE SET owner=excluded.owner,locked_until=excluded.locked_until
    WHERE locked_until<=? AND (revision IS NOT ? OR work IS NOT NULL) RETURNING revision,work,records`)
    .bind(repository, tag, owner, now + 120000, now, revision).first()
  if (!row) {
    const other = await read.first()
    const same = other?.revision === revision
    return response(same && !other.unfinished ? 'ready' : 'pending', same ? JSON.parse(other.records) : [])
  }
  const matches = row.revision === revision
  const work = matches && row.work ? JSON.parse(row.work) : newWork(entry)
  const records = new Map((matches ? JSON.parse(row.records) : []).map(pr => [pr.number, pr]))
  const get = graduationRequest(env, repository, options.fetch || fetch, signal)
  let complete = false, failure
  try {
    for (let i = 0; work.page && i < 3; i++) await collectRange(get, work, snapshot)
    if (!work.shas.length && !work.page) complete = true
    else if (!work.page) {
      // Publish the first partial batch quickly, then advance the slower association
      // scan in larger checkpoints while keeping only three requests in flight.
      const batches = work.associations ? 3 : 1
      for (let i = 0; i < batches && !complete; i++) {
        await nextBatch(get, work, repository, records)
        if (!work.numbers.length) work.associations ??= unmatchedCommits(work, records)
        complete = work.associations?.length === 0
      }
    }
  } catch (error) {
    failure = error
  }
  const result = [...records.values()]
  const delay = failure?.retryAfter || (failure ? 15 : 2)
  const saved = await db.prepare(`UPDATE graduation_merge_history SET revision=?,work=?,records=?,locked_until=?,owner=NULL
    WHERE repository=? AND tag=? AND owner=? RETURNING repository`)
    .bind(revision, complete ? null : JSON.stringify(work), JSON.stringify(result), failure ? Date.now() + delay * 1000 : 0,
      repository, tag, owner).first()
  if (!saved) return response('pending', [])
  if (failure && !failure.status && !failure.retryAfter) throw failure
  return response(complete ? 'ready' : 'pending', result, delay)
}
