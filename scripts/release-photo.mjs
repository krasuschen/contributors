import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { graduationDataPath } from '../src/graduation-data.js'
import { featuredTags, photoReleases, releaseBase, releasePullRequests } from '../src/graduation-releases.js'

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
  const compareUrl = 'https://github.com/' + repository + '/compare/' + encodeURIComponent(base) + '...' + encodeURIComponent(tag)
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
      if (!/^[\da-f]{40}$/i.test(commit.sha)) throw new Error('Invalid GitHub commit SHA for ' + ref)
      return commit.sha
    }))
  }
  return resolved.get(key)
}

async function discover(repository) {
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
  const manifest = []
  const updates = []
  for (const item of selected) {
    const tag = item.tag_name
    const release = item.body_html ? item : await github(repository, 'releases/tags/' + encodeURIComponent(tag), 'application/vnd.github.full+json')
    const base = releaseBase(repository, release, all)
    manifest.push({ tag, base, publishedAt: release.published_at, prs: releasePullRequests(repository, release) })
    const [baseSha, headSha] = await Promise.all([resolveRef(repository, base), resolveRef(repository, tag)])
    const output = join('public', graduationDataPath(tag))
    const cached = await readCached(output)
    if (cached?.repository === repository && cached.base === base && cached.tag === tag &&
        cached.baseSha === baseSha && cached.headSha === headSha && Array.isArray(cached.contributors)) continue
    updates.push({ output, data: await compare(repository, base, tag, baseSha, headSha) })
  }
  // All network work completes before changing any public file. Publish the index last.
  for (const { output, data } of updates) await writeJson(output, data)
  await writeJson('public/data/release-photos.json', { repository, releases: manifest })
}

const args = process.argv.slice(2)
if (args.length) {
  const [repository, base, tag, output] = args
  if (args.length !== 4 || !/^[\w.-]+\/[\w.-]+$/.test(repository) || !base || !tag || !output) {
    throw new Error('Usage: node scripts/release-photo.mjs OWNER/REPO BASE_REF RELEASE_REF OUTPUT.json')
  }
  const [baseSha, headSha] = await Promise.all([resolveRef(repository, base), resolveRef(repository, tag)])
  await writeJson(output, await compare(repository, base, tag, baseSha, headSha))
} else {
  await discover('langgenius/dify')
}
