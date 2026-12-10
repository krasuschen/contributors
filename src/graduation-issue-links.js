import { normalizeLogin, repositoryPattern } from './github.js'

export function validIssue(issue) {
  if (typeof issue?.repository !== 'string' || !repositoryPattern.test(issue.repository) ||
      !Number.isSafeInteger(issue.number) || issue.number <= 0 ||
      (issue.title !== undefined && typeof issue.title !== 'string')) return false
  const [owner, repo] = issue.repository.split('/')
  return Boolean(normalizeLogin(owner)) && repo.length <= 100 && repo !== '.' && repo !== '..'
}

export function issueLabel(issue, sourceRepository) {
  const prefix = issue.repository.toLowerCase() === sourceRepository.toLowerCase() ? '' : issue.repository
  return prefix + '#' + issue.number
}

export function uniqueIssues(issues) {
  const found = new Map()
  for (const issue of issues) {
    if (!validIssue(issue)) continue
    const { repository, number, title } = issue
    const key = repository.toLowerCase() + '#' + number
    const previous = found.get(key)
    const link = previous || { repository, number }
    if (title) link.title = title
    if (Array.isArray(issue.labels)) {
      link.labels = [...new Set(issue.labels.filter(label => typeof label === 'string'))].sort()
      if (issue.completed) link.completed = true
      else delete link.completed
    }
    found.set(key, link)
  }
  return [...found.values()]
}

function sameLabels(a, b) {
  return a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((label, i) => label === b[i]))
}

export function sameIssues(a, b) {
  return a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((issue, i) =>
    issue.number === b[i].number && issue.repository === b[i].repository && issue.title === b[i].title &&
    issue.completed === b[i].completed && sameLabels(issue.labels, b[i].labels)))
}

const labelKinds = [
  ['bug', /^(?:bug|bugfix|defect|regression)$/],
  ['feature', /^(?:feat|feature|feature request)$/],
  ['tune', /^(?:opt|optimisation|optimization|perf|performance|enhancement|refactor)$/]
]

export function issueEncounter(issue) {
  if (!issue?.labels?.length) return
  const parts = issue.labels.flatMap(label => label.toLowerCase().replace(/[^a-z0-9:/ -]/g, '')
    .split(/[:/]/).map(part => part.trim().replace(/-/g, ' ')))
  const kind = labelKinds.find(([, match]) => parts.some(part => match.test(part)))?.[0]
  return kind === 'bug' && issue.completed ? 'stomp' : kind
}

// Give the most prominent tag to a classified issue, keeping the original order for ties.
export function featuredIssue(issues, turn = 0) {
  if (!issues?.length) return
  const classified = issues.filter(issue => issueEncounter(issue))
  return classified.length ? classified[turn % classified.length] : issues[0]
}
