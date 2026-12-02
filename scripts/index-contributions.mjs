import fs from 'node:fs/promises'
import { dirname } from 'node:path'
import { eventFromCommit, eventFromIssue, findLink, firstEvent, repositoryPattern } from '../src/github.js'

const repository = process.env.SOURCE_REPOSITORY || 'langgenius/dify'
const token = process.env.GITHUB_TOKEN
const output = process.argv[2] || 'public/data/contributions.json'
const samplePages = Number(process.env.INDEX_SAMPLE_PAGES || 0)

if (!repositoryPattern.test(repository)) throw new Error('SOURCE_REPOSITORY must use owner/repository format')
if (!token) throw new Error('GITHUB_TOKEN is required')
if (!Number.isSafeInteger(samplePages) || samplePages < 0) throw new Error('INDEX_SAMPLE_PAGES must be a positive integer')

const contributors = Object.create(null)
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

async function request(path, payload) {
  const url = new URL(path, 'https://api.github.com')
  if (url.origin !== 'https://api.github.com') throw new Error('Invalid GitHub API host')
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, {
        method: payload ? 'POST' : 'GET',
        body: payload ? JSON.stringify(payload) : undefined,
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(30_000)
      })
      if (response.ok) return { body: await response.json(), links: response.headers.get('link') }
      if ([403, 429].includes(response.status) || response.status >= 500) {
        const seconds = Number(response.headers.get('retry-after')) || 2 ** attempt
        if (attempt < 3) {
          await pause(Math.min(seconds, 60) * 1000)
          continue
        }
      }
      throw new Error(`GitHub returned ${response.status} for ${url.pathname}`)
    } catch (error) {
      if (attempt === 3 || error.message.startsWith('GitHub returned')) throw error
      await pause(1000 * (attempt + 1))
    }
  }
}

function record(login, event) {
  if (!login || !event.date) return
  const key = login.toLowerCase()
  if (firstEvent(contributors[key], event) === event) contributors[key] = { login, ...event }
}

async function scan(base, consume) {
  const { body, links } = await request(base)
  body.forEach(consume)
  const last = findLink(links, 'last')
  const next = findLink(links, 'next')
  if (!last && next) {
    let page = next
    for (let count = 1; page && (!samplePages || count < samplePages); count++) {
      const result = await request(page)
      result.body.forEach(consume)
      page = findLink(result.links, 'next')
    }
    return
  }
  const available = last ? Number(new URL(last).searchParams.get('page')) : 1
  const total = samplePages ? Math.min(samplePages, available) : available
  for (let cursor = 2; cursor <= total; cursor += 4) {
    const pages = Array.from({ length: Math.min(4, total - cursor + 1) }, (_, i) => cursor + i)
    await Promise.all(pages.map(async page => {
      const url = new URL(base, 'https://api.github.com')
      url.searchParams.set('page', String(page))
      const result = await request(url)
      result.body.forEach(consume)
    }))
  }
}

const [owner, name] = repository.split('/')

async function listConnection(field, cursor) {
  const query = `query($owner: String!, $name: String!, $cursor: String) {
    repository(owner: $owner, name: $name) {
      ${field}(first: 100, after: $cursor, orderBy: {field: CREATED_AT, direction: ASC}) {
        nodes { number title createdAt author { login __typename } }
        pageInfo { hasNextPage endCursor }
      }
    }
  }`
  const result = await request('/graphql', { query, variables: { owner, name, cursor } })
  const connection = result.body.data?.repository?.[field]
  if (!connection || result.body.errors?.length) throw new Error('GitHub GraphQL could not read the source repository')
  return connection
}

async function scanConnection(field, kind, initial) {
  let current = initial
  for (let page = 1; current; page++) {
    for (const item of current.nodes) {
      if (item.author?.__typename !== 'Bot') {
        record(item.author?.login, { kind, title: item.title, date: item.createdAt, ref: String(item.number) })
      }
    }
    if (!current.pageInfo.hasNextPage || (samplePages && page >= samplePages)) break
    current = await listConnection(field, current.pageInfo.endCursor)
  }
}

async function indexIssues() {
  let firstPages
  try {
    firstPages = await Promise.all([listConnection('issues', null), listConnection('pullRequests', null)])
  } catch {
    console.log('Using public REST endpoints for issues and pull requests.')
    const issues = `/repos/${repository}/issues?state=all&sort=created&direction=asc&per_page=100`
    await scan(issues, issue => {
      if (issue.user?.type !== 'Bot') record(issue.user?.login, eventFromIssue(issue))
    })
    return
  }
  await Promise.all([
    scanConnection('issues', 'issue', firstPages[0]),
    scanConnection('pullRequests', 'pull', firstPages[1])
  ])
}

async function indexCommits() {
  const head = (await request(`/repos/${repository}/commits?per_page=1`)).body[0]?.sha
  if (!head) return
  await scan(`/repos/${repository}/commits?sha=${head}&per_page=100`, commit => {
    if (commit.author?.type !== 'Bot') record(commit.author?.login, eventFromCommit(commit))
  })
}

await Promise.all([indexIssues(), indexCommits()])

const sorted = Object.fromEntries(Object.entries(contributors).sort(([a], [b]) => a.localeCompare(b)))
if (!samplePages && !Object.keys(sorted).length) throw new Error('The contribution scan returned no contributors')
await fs.mkdir(dirname(output), { recursive: true })
await fs.writeFile(output, JSON.stringify({ repository, complete: !samplePages, generatedAt: new Date().toISOString(), contributors: sorted }))
console.log(`Indexed ${Object.keys(sorted).length} contributors in ${repository}.`)
