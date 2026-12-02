import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { graduationDataPath, graduationReleases } from '../src/graduation-data.js'

const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN

async function generate(repository, base, tag, output) {
  async function github(path) {
    const response = await fetch('https://api.github.com/repos/' + repository + '/' + path, {
      headers,
      signal: AbortSignal.timeout(60000)
    })
    if (!response.ok) throw new Error('GitHub ' + response.status + ' for ' + path)
    return response.json()
  }

  // Resolve movable refs once so all pages use the same release boundaries.
  const [baseCommit, headCommit] = await Promise.all(
    [base, tag].map(ref => github('commits/' + encodeURIComponent(ref)))
  )
  const range = baseCommit.sha + '...' + headCommit.sha
  const compareUrl = 'https://github.com/' + repository + '/compare/' + encodeURIComponent(base) + '...' + encodeURIComponent(tag)
  const counts = new Map()
  const seen = new Set()
  let totalCommits
  let countedCommits = 0
  let unattributedCommits = 0
  let botCommits = 0

  for (let page = 1; ; page++) {
    const comparison = await github('compare/' + range + '?per_page=100&page=' + page)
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
  const snapshot = {
    repository, base, tag, baseSha: baseCommit.sha, headSha: headCommit.sha, compareUrl,
    totalCommits, countedCommits, unattributedCommits, botCommits, contributors
  }
  const temp = output + '.' + randomUUID() + '.tmp'
  await mkdir(dirname(output), { recursive: true })
  try {
    await writeFile(temp, JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' })
    await rename(temp, output)
  } finally {
    await rm(temp, { force: true })
  }
  console.log(contributors.length + ' contributors, ' + countedCommits + ' attributed commits, ' + totalCommits + ' total')
}

const args = process.argv.slice(2)
if (args.length) {
  const [repository, base, tag, output] = args
  if (args.length !== 4 || !/^[\w.-]+\/[\w.-]+$/.test(repository) || !base || !tag || !output) {
    throw new Error('Usage: node scripts/release-photo.mjs OWNER/REPO BASE_REF RELEASE_REF OUTPUT.json')
  }
  await generate(repository, base, tag, output)
} else {
  const repository = 'langgenius/dify'
  for (const { base, tag } of graduationReleases) {
    const output = join('public', graduationDataPath(tag))
    try {
      const cached = JSON.parse(await readFile(output, 'utf8'))
      if (cached.repository === repository && cached.base === base && cached.tag === tag && cached.contributors?.length) continue
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
    }
    await generate(repository, base, tag, output)
  }
}
