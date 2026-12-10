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
    if (!found.has(key) || (!found.get(key).title && title)) {
      found.set(key, { repository, number, ...(title && { title }) })
    }
  }
  return [...found.values()]
}

export function sameIssues(a, b) {
  return a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((issue, i) =>
    issue.number === b[i].number && issue.repository === b[i].repository && issue.title === b[i].title))
}
