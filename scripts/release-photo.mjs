import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { graduationDataPath, snapshotPath } from '../src/graduation-data.js'
import { featuredTags, photoReleases, releaseBase, releasePullRequests } from '../src/graduation-releases.js'

const manifestPath = 'public/data/release-photos.json'
const shaPattern = /^[a-f0-9]{40}$/i

function compareUrlFor(repository, base, tag) {
  return 'https://github.com/' + repository + '/compare/' + encodeURIComponent(base) + '...' + encodeURIComponent(tag)
}

async function github(repository, path, media = 'application/vnd.github+json') {
  const headers = { Accept: media, 'X-GitHub-Api-Version': '2022-11-28' }
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN
  const response = await fetch('https://api.github.com/repos/' + repository + '/' + path, {
    headers, signal: AbortSignal.timeout(60000)
  })
  if (!response.ok) throw new Error('GitHub ' + response.status + ' for ' + path)
  return response.json()
}

async function compare(repository, base, tag, baseSha, headSha) {
  const range = baseSha + '...' + headSha
  const compareUrl = compareUrlFor(repository, base, tag)
  const counts = new Map()
  const seen = new Set()
  let totalCommits
  let countedCommits = 0
  let unattributedCommits = 0
  let botCommits = 0
  for (let page = 1; ; page++) {
    const comparison = await github(repository, 'compare/' + range + '?per_page=100&page=' + page)
    totalCommits ??= comparison.total_commits
    if (!Number.isSafeInteger(totalCommits) || totalCommits < 0 || totalCommits !== comparison.total_commits) {
      throw new Error('Unexpected total in GitHub comparison')
    }
    for (const commit of comparison.commits) {
      if (!commit.sha || seen.has(commit.sha)) throw new Error('Missing or repeated SHA in GitHub comparison')
      seen.add(commit.sha)
      const author = commit.author
      if (author?.type === 'Bot' || /\[bot\]$/i.test(author?.login || '')) {
        botCommits++
      } else if (author?.type !== 'User' || !author.login) {
        unattributedCommits++
      } else {
        countedCommits++
        const key = author.login.toLowerCase()
        const contributor = counts.get(key) ?? { login: author.login, count: 0, url: commit.html_url }
        contributor.count++
        counts.set(key, contributor)
      }
    }
    if (seen.size === totalCommits) break
    if (seen.size > totalCommits || !comparison.commits.length) throw new Error('Incomplete GitHub comparison')
  }
  const contributors = [...counts.values()].sort((a, b) =>
    b.count - a.count || a.login.toLowerCase().localeCompare(b.login.toLowerCase(), 'en')
  )
  console.log(tag + ': ' + contributors.length + ' contributors, ' + countedCommits + ' attributed commits, ' + totalCommits + ' total')
  return { repository, base, tag, baseSha, headSha, compareUrl, totalCommits, countedCommits, unattributedCommits, botCommits, contributors }
}

async function writeJson(output, data) {
  await mkdir(dirname(output), { recursive: true })
  const temp = output + '.' + randomUUID() + '.tmp'
  try {
    await writeFile(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
    await rename(temp, output)
  } finally {
    await rm(temp, { force: true })
  }
}

async function readCached(output) {
  try {
    return JSON.parse(await readFile(output, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
    return null
  }
}

const resolved = new Map()
function resolveRef(repository, ref) {
  const key = repository + ':' + ref
  if (!resolved.has(key)) {
    resolved.set(key, github(repository, 'commits/' + encodeURIComponent(ref)).then(commit => {
      if (!shaPattern.test(commit.sha)) throw new Error('Invalid GitHub commit SHA for ' + ref)
      return commit.sha
    }))
  }
  return resolved.get(key)
}

function diskPath(relativeUrl) {
  return join('public', decodeURIComponent(relativeUrl))
}

function validSnapshot(data, repository, entry) {
  if (!data || data.repository !== repository || data.tag !== entry.tag || data.base !== entry.base ||
      !shaPattern.test(data.baseSha) || !shaPattern.test(data.headSha) ||
      data.compareUrl !== compareUrlFor(repository, entry.base, entry.tag) ||
      !Array.isArray(data.contributors)) return false
  if (entry.snapshot && entry.snapshot !== graduationDataPath(entry.tag, data.baseSha, data.headSha)) return false
  const counts = [data.totalCommits, data.countedCommits, data.unattributedCommits, data.botCommits]
  if (!counts.every(n => Number.isSafeInteger(n) && n >= 0) ||
      data.totalCommits !== data.countedCommits + data.unattributedCommits + data.botCommits) return false

  const logins = new Set()
  const commitPrefix = 'https://github.com/' + repository + '/commit/'
  let sum = 0
  let previousCount = Infinity
  for (const member of data.contributors) {
    if (typeof member?.login !== 'string' || !member.login || logins.has(member.login.toLowerCase()) ||
        !Number.isSafeInteger(member.count) || member.count <= 0 || member.count > previousCount ||
        typeof member.url !== 'string' || !member.url.startsWith(commitPrefix) ||
        !shaPattern.test(member.url.slice(commitPrefix.length))) return false
    previousCount = member.count
    logins.add(member.login.toLowerCase())
    sum += member.count
  }
  return sum === data.countedCommits
}

async function completeCache(repository, manifest) {
  if (manifest?.repository !== repository || !Array.isArray(manifest.releases) || !manifest.releases.length) return false
  const tags = new Set()
  for (const entry of manifest.releases) {
    const path = snapshotPath(entry)
    if (!path || tags.has(entry.tag) || typeof entry.base !== 'string' || !entry.base ||
        !Number.isFinite(Date.parse(entry.publishedAt)) || !Array.isArray(entry.prs) ||
        !entry.prs.every(pr => pr && Number.isSafeInteger(pr.number) && pr.number > 0 &&
          pr.url === 'https://github.com/' + repository + '/pull/' + pr.number)) return false
    tags.add(entry.tag)
    if (!validSnapshot(await readCached(diskPath(path)), repository, entry)) return false
  }
  return true
}

async function discover(repository, previous) {
  // Listing release metadata (not commits) across pages also handles backfilled release dates.
  const releases = new Map()
  for (let page = 1; ; page++) {
    const batch = await github(repository, 'releases?per_page=100&page=' + page)
    for (const item of batch) releases.set(item.tag_name, item)
    if (batch.length < 100) break
  }
  for (const historical of featuredTags) {
    if (!releases.has(historical) && !releases.has('v' + historical)) {
      const item = await github(repository, 'releases/tags/' + historical, 'application/vnd.github.full+json')
      releases.set(item.tag_name, item)
    }
  }
  const all = [...releases.values()]
  const selected = photoReleases(all)
  if (!selected.length) throw new Error('No stable published releases in ' + repository)
  const previousEntries = previous?.repository === repository && Array.isArray(previous.releases)
    ? previous.releases.filter(entry => snapshotPath(entry)) : []
  const previousTags = new Map(previousEntries.map(entry => [entry.tag, entry]))
  const manifest = []
  const updates = []
  for (const item of selected) {
    const tag = item.tag_name
    const release = item.body_html ? item : await github(repository, 'releases/tags/' + encodeURIComponent(tag), 'application/vnd.github.full+json')
    const base = releaseBase(repository, release, all)
    const entry = { tag, base, publishedAt: release.published_at, prs: releasePullRequests(repository, release) }
    const [baseSha, headSha] = await Promise.all([resolveRef(repository, base), resolveRef(repository, tag)])
    const old = previousTags.get(tag)
    const priorPath = old ? snapshotPath(old) : graduationDataPath(tag)
    const cached = await readCached(diskPath(priorPath))
    if (cached?.baseSha === baseSha && cached.headSha === headSha &&
        validSnapshot(cached, repository, { ...entry, snapshot: old?.snapshot })) {
      if (old?.snapshot) entry.snapshot = old.snapshot
    } else {
      // Keep any file still referenced by a previous index. Moved boundaries receive an
      // immutable URL; swapping the small index later publishes the new range atomically.
      if (old || cached) entry.snapshot = graduationDataPath(tag, baseSha, headSha)
      const data = await compare(repository, base, tag, baseSha, headSha)
      if (!validSnapshot(data, repository, entry)) throw new Error('Invalid generated snapshot for ' + tag)
      updates.push({ output: diskPath(snapshotPath(entry)), data })
    }
    manifest.push(entry)
  }
  // All network work completes before changing public files. Each write is atomic.
  for (const { output, data } of updates) await writeJson(output, data)
  const next = { repository, releases: manifest }
  if (!isDeepStrictEqual(previous, next)) await writeJson(manifestPath, next)

  const nextTags = new Set(manifest.map(item => item.tag))
  for (const old of previousEntries) {
    if (!nextTags.has(old.tag)) await rm(diskPath(snapshotPath(old)), { force: true })
  }
}

async function ensurePhotos(mode) {
  const repository = 'langgenius/dify'
  const previous = await readCached(manifestPath)
  if (mode !== '--refresh' && await completeCache(repository, previous)) return
  if (mode === '--check') throw new Error('Missing or invalid graduation photo cache')
  await discover(repository, previous)
}

const args = process.argv.slice(2)
if (!args.length || (args.length === 1 && ['--check', '--refresh'].includes(args[0]))) {
  await ensurePhotos(args[0])
} else {
  const [repository, base, tag, output] = args
  if (args.length !== 4 || !/^[\w.-]+\/[\w.-]+$/.test(repository) || !base || !tag || !output) {
    throw new Error('Usage: node scripts/release-photo.mjs [--check | --refresh | OWNER/REPO BASE_REF RELEASE_REF OUTPUT.json]')
  }
  const [baseSha, headSha] = await Promise.all([resolveRef(repository, base), resolveRef(repository, tag)])
  await writeJson(output, await compare(repository, base, tag, baseSha, headSha))
}
