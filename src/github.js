export const loginPattern = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i
export const repositoryPattern = /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i

export function githubId(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return undefined
  return /^[1-9]\d{0,19}$/.test(value) ? String(value) : undefined
}

export function normalizeLogin(value) {
  const typed = value.trim().replace(/^@/, '')
  return loginPattern.test(typed) && !typed.includes('--') ? typed : ''
}

export function findLink(header, relation) {
  for (const link of (header || '').split(',')) {
    const match = link.match(/<([^>]+)>;\s*rel="([^"]+)"/)
    if (match?.[2] === relation) return match[1]
  }
  return null
}

export function eventFromIssue(issue) {
  return {
    kind: issue.pull_request ? 'pull' : 'issue',
    title: issue.title,
    date: issue.created_at,
    ref: String(issue.number)
  }
}

export function eventFromCommit(result) {
  return {
    kind: 'commit',
    title: result.commit.message.split('\n')[0],
    date: result.commit.author.date,
    ref: result.sha
  }
}

export function firstEvent(...events) {
  return events.filter(Boolean).sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || a.ref.localeCompare(b.ref))[0] || null
}

export function contributionUrl(repository, event) {
  const directories = { commit: 'commit', issue: 'issues', pull: 'pull' }
  return `https://github.com/${repository}/${directories[event.kind]}/${event.ref}`
}

export function contributionIndex(data, repository) {
  const contributors = data?.contributors
  if (data?.repository !== repository || !contributors || typeof contributors !== 'object' || Array.isArray(contributors)) return null
  if (data.complete === true && !Object.keys(contributors).length) return null
  return data
}

export function contributorNumber(index, login) {
  const contributors = index?.contributors
  const key = login.toLowerCase()
  if (index?.complete !== true || !contributors || !Object.hasOwn(contributors, key)) return

  const { date } = contributors[key]
  let number = 1
  for (const [otherLogin, other] of Object.entries(contributors)) {
    if (other.date < date || (other.date === date && otherLogin < key)) number++
  }
  return number
}

async function github(path, signal) {
  const url = new URL(path, 'https://api.github.com')
  if (url.origin !== 'https://api.github.com') throw new Error('github')
  const response = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json' },
    signal
  })
  if (response.status === 404) throw new Error('notfound')
  if (response.status === 429 || response.status === 403) throw new Error('limit')
  if (!response.ok) throw new Error('github')
  return { body: await response.json(), links: response.headers.get('link') }
}

async function findFirstCommit(repository, login, signal) {
  const query = new URLSearchParams({ author: login, per_page: '100' })
  const first = await github(`/repos/${repository}/commits?${query}`, signal)
  const canonical = login.toLowerCase()
  const firstOnPage = page => firstEvent(...page.body.filter(commit => commit.author?.login.toLowerCase() === canonical).map(eventFromCommit))
  let earliest = firstOnPage(first)
  let next = findLink(first.links, 'next')
  while (next) {
    const page = await github(next, signal)
    earliest = firstEvent(earliest, firstOnPage(page))
    next = findLink(page.links, 'next')
  }
  return earliest
}

export async function lookup(login, repository, { index, signal, allowLive = false } = {}) {
  const key = login.toLowerCase()
  const contributors = index?.contributors
  const cached = contributors && Object.hasOwn(contributors, key) ? contributors[key] : null
  if (index?.complete === true) return cached
  if (!allowLive) throw new Error('indexUnavailable')
  if (cached) return cached
  const { body: user } = await github(`/users/${encodeURIComponent(login)}`, signal)
  const canonical = user.login
  if (contributors && Object.hasOwn(contributors, canonical.toLowerCase())) return contributors[canonical.toLowerCase()]
  const query = new URLSearchParams({ q: `repo:${repository} author:${canonical}`, sort: 'created', order: 'asc', per_page: '1' })
  const [issues, commit] = await Promise.all([
    github(`/search/issues?${query}`, signal),
    findFirstCommit(repository, canonical, signal)
  ])
  if (issues.body.incomplete_results) throw new Error('github')
  const issue = issues.body.items[0] ? eventFromIssue(issues.body.items[0]) : null
  const event = firstEvent(issue, commit)
  return event ? { login: canonical, ...event } : null
}
