import { uniqueIssues, validIssue } from './graduation-issue-links.js'
import { graduationBatchSignal, graduationCooldown, graduationGraphqlRequest, graduationRequest } from './graduation-github.js'
import { getGraduationPhoto } from './graduation-history.js'
import { referencedIssues } from './graduation-issue-references.js'
import { getGraduationMerges } from './graduation-merges.js'

const day = 86400000
const pageSize = 10
const fullPull = 'application/vnd.github.full+json'

async function fetchClosingIssues(read, repository, progress) {
  const pending = progress.filter(item => !item.done)
  if (!pending.length) return
  const [owner, name] = repository.split('/')
  const variables = { owner, name }
  const declarations = ['$owner:String!', '$name:String!']
  const fields = pending.map((item, i) => {
    declarations.push('$after' + i + ':String')
    variables['after' + i] = item.cursor ?? null
    return `pr${i}:pullRequest(number:${item.number}) {
      number ${item.cursor ? '' : 'bodyHTML'} closingIssuesReferences(first:100,after:$after${i}) {
        nodes { number title state stateReason labels(first:100) { nodes { name } } repository { nameWithOwner visibility } }
        pageInfo { hasNextPage endCursor }
      }
    }`
  })
  const data = await read(`query(${declarations.join(',')}) {
    repository(owner:$owner,name:$name) { visibility ${fields.join('\n')} }
  }`, variables)
  if (!data || !Object.hasOwn(data, 'repository')) throw new Error('Invalid GitHub repository')
  const source = data.repository
  if (source !== null && !['PUBLIC', 'INTERNAL', 'PRIVATE'].includes(source?.visibility)) throw new Error('Invalid GitHub repository visibility')
  for (const [i, item] of pending.entries()) {
    const pull = source?.['pr' + i]
    // A publication token might also be able to read private and internal repositories.
    if (!source || source.visibility !== 'PUBLIC' || pull === null) {
      item.issues = []
      item.done = true
      continue
    }
    const connection = pull?.closingIssuesReferences
    if (pull?.number !== item.number || !Array.isArray(connection?.nodes) || typeof connection.pageInfo?.hasNextPage !== 'boolean') {
      throw new Error('Invalid GitHub issue connection')
    }
    const issues = [...item.issues]
    if (!item.cursor) issues.push(...(referencedIssues({ body_html: pull.bodyHTML }, repository) || []))
    for (const issue of connection.nodes) {
      if (issue?.repository?.visibility !== 'PUBLIC') continue
      const link = { repository: issue.repository.nameWithOwner, number: issue.number, title: issue.title }
      if (!validIssue(link)) throw new Error('Invalid GitHub issue')
      link.labels = (issue.labels?.nodes ?? []).map(label => label.name)
      if (issue.state === 'CLOSED' && issue.stateReason === 'COMPLETED') link.completed = true
      issues.push(link)
    }
    const { hasNextPage, endCursor } = connection.pageInfo
    if (hasNextPage && (!endCursor || endCursor === item.cursor)) throw new Error('Invalid GitHub issue cursor')
    item.issues = uniqueIssues(issues)
    item.cursor = endCursor
    item.done = !hasNextPage
  }
}

async function fetchBodyIssues(read, repository, progress) {
  const pending = progress.filter(item => !item.done)
  for (let i = 0; i < pending.length; i += 3) {
    const results = await Promise.allSettled(pending.slice(i, i + 3).map(async item => {
      try {
        const pull = await read('pulls/' + item.number, fullPull)
        if (pull.number !== item.number || pull.base?.repo?.full_name?.toLowerCase() !== repository.toLowerCase()) {
          throw new Error('Invalid GitHub pull request')
        }
        const issues = referencedIssues(pull, repository)
        if (!issues) throw new Error('Missing rendered PR body')
        item.issues = issues
      } catch (error) {
        if (error.status !== 404 && error.status !== 410) throw error
        item.issues = []
      }
      item.done = true
    }))
    const failure = results.find(result => result.status === 'rejected')
    if (failure) throw failure.reason
  }
}

// Body references contain only an issue number. Look up each distinct same-repo
// issue once per page, anonymously so only public metadata can enter the cache.
async function enrichReferences(read, repository, progress) {
  const grouped = new Map()
  for (const { issues } of progress) {
    for (const issue of issues) {
      if (issue.repository.toLowerCase() !== repository.toLowerCase()) continue
      if (!grouped.has(issue.number)) grouped.set(issue.number, [])
      grouped.get(issue.number).push(issue)
    }
  }
  let reads = 0
  for (const [number, links] of grouped) {
    if (links.every(link => link.labels)) continue
    let metadata = links.find(link => link.labels)
    if (!metadata) {
      if (reads++ >= 8) return 'more'
      try {
        const detail = await read('issues/' + number)
        metadata = { labels: [] }
        if (detail.number === number && !detail.pull_request && Array.isArray(detail.labels)) {
          metadata.labels = detail.labels.map(label => label.name)
          metadata.completed = detail.state === 'closed' && detail.state_reason === 'completed'
        }
      } catch (error) {
        if (error.status !== 404 && error.status !== 410) return 'unavailable'
        metadata = { labels: [] }
      }
    }
    for (const link of links) {
      link.labels = metadata.labels
      if (metadata.completed) link.completed = true
    }
  }
}

export async function getGraduationIssues(env, release, page, options = {}) {
  if (!Number.isSafeInteger(page) || page < 1) return { status: 'missing' }
  const signal = options.signal ?? graduationBatchSignal()
  const photo = options.photo ?? await getGraduationPhoto(env, release, { ...options, signal, cacheOnly: true })
  if (photo.status !== 'ready') return { status: 'pending', retryAfter: photo.retryAfter }
  const { repository, tag, headSha, baseSha } = photo.snapshot
  const mergeOptions = { ...options, photo, signal, cacheOnly: true }
  let merges = await getGraduationMerges(env, release, mergeOptions)
  if (merges.status !== 'ready' && !options.cacheOnly && !merges.active && merges.retryAfter <= 5) {
    merges = await getGraduationMerges(env, release, { ...mergeOptions, cacheOnly: false })
  }
  if (merges.status !== 'ready') return { status: 'pending', retryAfter: merges.retryAfter, active: merges.active }
  // Merge pages are published newest first. Feed the plaza its earliest throws first.
  const ordered = [...merges.records].sort((a, b) => Date.parse(a.mergedAt) - Date.parse(b.mergedAt) || a.number - b.number)
  const batch = ordered.slice((page - 1) * pageSize, page * pageSize)
  if (!batch.length) return page === 1 ? { status: 'ready', records: [], nextPage: null } : { status: 'missing' }
  const nextPage = page * pageSize < ordered.length ? page + 1 : null
  const authenticated = Boolean(env.GITHUB_TOKEN)
  const revision = JSON.stringify([baseSha, headSha, photo.entry.updatedAt, authenticated, 'labels-v1', batch.map(pr => pr.number)])
  const keys = [repository, tag, page, revision]
  const db = env.DB
  const read = () => db.prepare(`SELECT body,owner,locked_until,fresh_until FROM graduation_issue_pages
    WHERE repository=? AND tag=? AND page=? AND revision=?`).bind(...keys).first()
  function current(row) {
    if (!row) return
    const now = Date.now()
    const fresh = row.fresh_until > now, locked = row.locked_until > now
    if (row.body && (fresh || ((locked || options.cacheOnly) && row.fresh_until + 6 * day > now))) {
      return { status: 'ready', records: JSON.parse(row.body), nextPage,
        ...(!fresh && { stale: true }), ...(!fresh && !locked && { needsRefresh: true }) }
    }
    if (locked) return { status: 'pending', active: Boolean(row.owner),
      retryAfter: row.owner ? 2 : Math.max(1, Math.ceil((row.locked_until - now) / 1000)) }
  }
  const cached = current(await read())
  if (cached && !cached.needsRefresh) return cached
  if (options.cacheOnly) {
    const cooldown = await graduationCooldown(env, repository)
    return cached ? { ...cached, needsRefresh: !cooldown } : { status: 'pending', retryAfter: cooldown || 2 }
  }

  const owner = crypto.randomUUID(), now = Date.now()
  const lease = await db.prepare(`INSERT INTO graduation_issue_pages(repository,tag,page,revision,owner,locked_until)
    VALUES(?,?,?,?,?,?) ON CONFLICT(repository,tag,page) DO UPDATE SET
      body=CASE WHEN revision=excluded.revision THEN body END,
      progress=CASE WHEN revision=excluded.revision THEN progress END,
      fresh_until=CASE WHEN revision=excluded.revision THEN fresh_until ELSE 0 END,
      revision=excluded.revision,owner=excluded.owner,locked_until=excluded.locked_until
    WHERE revision<>excluded.revision OR (locked_until<=? AND fresh_until<=?) RETURNING body,progress`)
    .bind(...keys, owner, now + 60000, now, now).first()
  if (!lease) return current(await read()) || { status: 'pending', retryAfter: 2 }
  const progress = lease.progress ? JSON.parse(lease.progress) : batch.map(pr => {
    // Bootstrap new anonymous pages from the merge scan; expired pages re-read the PR.
    const embedded = !authenticated && !lease.body && Array.isArray(pr.referencedIssues)
    return { number: pr.number, issues: embedded ? pr.referencedIssues : [], done: embedded }
  })
  let delay = 0, enrichment
  try {
    const request = options.fetch || fetch
    if (authenticated) {
      try {
        await fetchClosingIssues(graduationGraphqlRequest(env, repository, request, signal), repository, progress)
      } catch (error) {
        if (error.rateLimited || (error.status !== 401 && error.status !== 403)) throw error
        await fetchBodyIssues(graduationRequest({ DB: db }, repository, request, signal), repository, progress)
      }
    } else await fetchBodyIssues(graduationRequest(env, repository, request, signal), repository, progress)
    if (progress.every(item => item.done)) {
      // Anonymous label quota must not suspend the authenticated merge and review feeds.
      const cooldownKey = authenticated ? repository + '/anonymous-labels' : repository
      const readPublic = graduationRequest({ DB: db }, repository, request, signal, cooldownKey)
      enrichment = await enrichReferences(readPublic, repository, progress)
    }
  } catch (error) {
    delay = Math.max(1, Math.min(86400, Math.ceil(error.retryAfter || 30)))
  }
  if (delay || enrichment === 'more' || progress.some(item => !item.done)) {
    await db.prepare(`UPDATE graduation_issue_pages SET progress=?,locked_until=?,owner=NULL
      WHERE repository=? AND tag=? AND page=? AND revision=? AND owner=?`)
      .bind(JSON.stringify(progress), delay ? Date.now() + delay * 1000 : 0, ...keys, owner).run()
    return current(await read()) || { status: 'pending', retryAfter: delay || 2 }
  }
  const records = progress.map(({ number, issues }) => ({ number, issues }))
  const saved = await db.prepare(`UPDATE graduation_issue_pages SET body=?,progress=NULL,fresh_until=?,owner=NULL,locked_until=0
    WHERE repository=? AND tag=? AND page=? AND revision=? AND owner=? RETURNING page`)
    .bind(JSON.stringify(records), Date.now() + (enrichment === 'unavailable' ? 300000 : day), ...keys, owner).first()
  return saved ? { status: 'ready', records, nextPage } : { status: 'pending', retryAfter: 2 }
}
