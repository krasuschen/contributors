import { graduationDataPath } from './graduation-data.js'
import { addComparisonPage, createTally, snapshotFromTally } from './graduation-compare.js'
import { featuredTags, photoReleases, releaseBase, releasePullRequests } from './graduation-releases.js'
import { repositoryPattern } from './github.js'

const manifestPath = 'data/release-photos.json'
const releasePageSize = 30

function freshCheckpoint() {
  return { catalog: [], page: 1, selected: null, current: null, entries: [], refs: {} }
}

function metadata({ tag_name, published_at, draft, prerelease }) {
  return { tag_name, published_at, draft, prerelease }
}

// The first comparison page may contain many megabytes of patch data after the commit list.
// Stop consuming it once the response prefix forms a complete comparison without "files".
async function comparisonJson(response) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return JSON.parse(text + decoder.decode())
    const start = Math.max(0, text.length - 32)
    text += decoder.decode(value, { stream: true })
    const files = /,\s*"files"\s*:/g
    files.lastIndex = start
    for (let match; (match = files.exec(text));) {
      try {
        const prefix = JSON.parse(text.slice(0, match.index) + '}')
        if (Array.isArray(prefix.commits) && Number.isSafeInteger(prefix.total_commits)) {
          await reader.cancel()
          return prefix
        }
      } catch {
        // A nested field or quoted text can match the marker without ending a comparison.
      }
    }
  }
}

async function github(repository, path, token, request, media = 'application/vnd.github+json') {
  const headers = { Accept: media, 'User-Agent': 'Dify-Contributor-Plaza', 'X-GitHub-Api-Version': '2022-11-28' }
  if (token) headers.Authorization = 'Bearer ' + token
  const response = await request('https://api.github.com/repos/' + repository + '/' + path, {
    headers, redirect: 'manual', signal: AbortSignal.timeout(30000)
  })
  if (!response.ok) {
    const error = new Error('GitHub returned ' + response.status + ' for ' + path)
    error.restart = response.status === 404 || response.status === 422
    throw error
  }
  if (media === 'application/vnd.github.sha') {
    const sha = (await response.text()).trim()
    if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid tag boundary from GitHub')
    return sha
  }
  return path.startsWith('compare/') ? comparisonJson(response) : response.json()
}

function publicEntry(current) {
  return { tag: current.tag, base: current.base, publishedAt: current.publishedAt, prs: current.prs,
    snapshot: graduationDataPath(current.tag, current.baseSha, current.headSha) }
}

export async function syncGraduationPhotos(env, { fetch: request = fetch, maxRequests = 28, resumeOnly = false } = {}) {
  const repository = env.SOURCE_REPOSITORY || 'langgenius/dify'
  if (!repositoryPattern.test(repository)) throw new Error('Invalid source repository')
  if (!Number.isInteger(maxRequests) || maxRequests <= 0) throw new Error('Invalid sync request budget')
  const db = env.DB
  const owner = crypto.randomUUID()
  const now = Date.now()
  // A cron invocation can run up to 15 minutes. An abandoned invocation is recoverable.
  const lease = await db.prepare(`INSERT INTO graduation_photo_sync(repository,owner,locked_until)
    VALUES(?,?,?) ON CONFLICT(repository) DO UPDATE SET owner=excluded.owner,locked_until=excluded.locked_until
    WHERE graduation_photo_sync.locked_until<=? RETURNING checkpoint`).bind(repository, owner, now + 16 * 60000, now).first()
  if (!lease) return { status: 'busy' }

  // The CHECK constraint turns loss of this lease into a transaction failure, including
  // for a delayed invocation trying to publish after another invocation has taken over.
  const finish = progress => db.prepare(`UPDATE graduation_photo_sync SET
    locked_until=CASE WHEN owner=? THEN 0 ELSE -1 END, owner=NULL, checkpoint=? WHERE repository=?`)
    .bind(owner, progress && JSON.stringify(progress), repository)
  const clearSeen = () => db.prepare('DELETE FROM graduation_photo_seen WHERE repository=?').bind(repository)
  try {
    const assets = await db.prepare(`SELECT path, generation, json_extract(body,'$.base') AS base, CASE WHEN path=? THEN body END AS manifest
      FROM graduation_photo_assets WHERE repository=?`).bind(manifestPath, repository).all()
    const live = assets.results.find(row => row.path === manifestPath)
    if (!lease.checkpoint && live && resumeOnly) {
      await finish(null).run()
      return { status: 'unchanged' }
    }
    const known = new Map(assets.results.map(row => [row.path, row.base]))
    const progress = lease.checkpoint ? JSON.parse(lease.checkpoint) : freshCheckpoint()
    const staged = []
    let requests = 0
    function get(path, media) {
      requests++
      return github(repository, path, env.GITHUB_TOKEN, request, media)
    }
    let tally = createTally(progress.tally)
    // Reserve headroom for D1 reads, checkpointing and the atomic publish. A partial
    // comparison keeps its immutable SHAs and exact next page for the next hourly tick.
    while (requests < Math.min(maxRequests, 28) && requests + staged.length < 39) {
      if (!progress.selected) {
        if (progress.page) {
          const page = await get('releases?per_page=' + releasePageSize + '&page=' + progress.page)
          progress.catalog.push(...page.map(metadata))
          progress.page = page.length === releasePageSize ? progress.page + 1 : 0
          continue
        }
        const wanted = repository.toLowerCase() === 'langgenius/dify' ? featuredTags : []
        const catalog = new Map(progress.catalog.map(item => [item.tag_name, item]))
        const missing = wanted.find(tag => !catalog.has(tag) && !catalog.has('v' + tag))
        if (missing) {
          progress.catalog.push(metadata(await get('releases/tags/' + encodeURIComponent(missing))))
          continue
        }
        progress.selected = photoReleases([...catalog.values()], wanted).map(item => item.tag_name)
        if (!progress.selected.length) throw Object.assign(new Error('No stable published releases'), { restart: true })
      }

      const tag = progress.selected[progress.entries.length]
      if (!tag) break
      if (!progress.current) {
        const release = await get('releases/tags/' + encodeURIComponent(tag), 'application/vnd.github.full+json')
        if (release.tag_name !== tag || release.draft || release.prerelease || !Number.isFinite(Date.parse(release.published_at))) {
          throw Object.assign(new Error('Release changed during discovery'), { restart: true })
        }
        let base
        try {
          base = releaseBase(repository, release, progress.catalog)
        } catch (error) {
          error.restart = true
          throw error
        }
        progress.current = { tag, base, publishedAt: release.published_at,
          prs: releasePullRequests(repository, release), page: 1 }
        continue
      }

      const current = progress.current
      const missingRef = [current.base, tag].find(ref => !Object.hasOwn(progress.refs, 'ref:' + ref))
      if (missingRef) {
        progress.refs['ref:' + missingRef] = await get('commits/' + encodeURIComponent(missingRef), 'application/vnd.github.sha')
        continue
      }
      current.baseSha = progress.refs['ref:' + current.base]
      current.headSha = progress.refs['ref:' + tag]
      const entry = publicEntry(current)
      if (known.has(entry.snapshot)) {
        // Two tag names may point to the same base commit. Match the published
        // immutable payload's base label when a release note switches aliases.
        entry.base = known.get(entry.snapshot)
      } else {
        const range = current.baseSha + '...' + current.headSha
        const comparison = await get('compare/' + range + '?per_page=100&page=' + current.page)
        const shas = []
        const complete = addComparisonPage(tally, comparison, sha => shas.push(sha))
        // PRIMARY KEY(repository,sha) prevents repeats both within and across resumed pages.
        staged.push(db.prepare(`INSERT INTO graduation_photo_seen(repository,sha)
          SELECT ?,value FROM json_each(?)`).bind(repository, JSON.stringify(shas)))
        if (!complete) {
          current.page++
          continue
        }
        const body = JSON.stringify(snapshotFromTally(repository, current, tally))
        staged.push(db.prepare(`INSERT INTO graduation_photo_assets(repository,path,body)
          VALUES(?,?,?)`).bind(repository, entry.snapshot, body), clearSeen())
        known.set(entry.snapshot, current.base)
        tally = createTally()
        delete progress.tally
      }
      progress.entries.push(entry)
      progress.current = null
    }

    if (!progress.selected || progress.entries.length !== progress.selected.length) {
      if (tally.totalCommits !== null) progress.tally = { ...tally, contributors: [...tally.contributors.values()] }
      await db.batch([finish(progress), ...staged])
      return { status: 'pending' }
    }

    const body = JSON.stringify({ repository, releases: progress.entries })
    if (live?.manifest === body && !staged.length) {
      await finish(null).run()
      return { status: 'unchanged' }
    }
    const generation = (live?.generation || 0) + 1
    const paths = JSON.stringify(progress.entries.map(entry => entry.snapshot))
    staged.push(
      db.prepare(`UPDATE graduation_photo_assets SET generation=? WHERE repository=?
        AND path IN (SELECT value FROM json_each(?))`).bind(generation, repository, paths),
      db.prepare(`INSERT INTO graduation_photo_assets(repository,path,body,generation) VALUES(?,?,?,?)
        ON CONFLICT(repository,path) DO UPDATE SET body=excluded.body,generation=excluded.generation`)
        .bind(repository, manifestPath, body, generation),
      db.prepare(`DELETE FROM graduation_photo_assets WHERE repository=? AND
        (generation IS NULL OR generation<?)`).bind(repository, generation - 1)
    )
    await db.batch([finish(null), ...staged])
    return { status: 'published' }
  } catch (error) {
    if (error.restart || String(error.message).includes('UNIQUE constraint failed: graduation_photo_seen')) {
      // Deleted releases or renamed refs can invalidate a pinned plan. Start discovery
      // afresh next time, while continuing to serve the published directory.
      await db.batch([finish(freshCheckpoint()), clearSeen(),
        db.prepare('DELETE FROM graduation_photo_assets WHERE repository=? AND generation IS NULL').bind(repository)])
    } else {
      await db.prepare(`UPDATE graduation_photo_sync SET owner=NULL,locked_until=0, checkpoint=COALESCE(checkpoint,?)
        WHERE repository=? AND owner=?`).bind(JSON.stringify(freshCheckpoint()), repository, owner).run()
    }
    throw error
  }
}
