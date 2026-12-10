import { validIssue } from './graduation-issue-links.js'

// GitHub marks issue hovercards in its rendered PR body. Plain #numbers also
// identify pull requests, code samples and headings, so only consume typed links.
export function referencedIssues(pr, repository) {
  if (typeof pr.body_html !== 'string') return pr.body === null ? [] : undefined
  const issues = new Map()
  const html = pr.body_html.replace(/<!--[\s\S]*?(?:-->|$)/g, '')
  for (const [tag] of html.matchAll(/<a\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    const attrs = new Map()
    for (const [, key, , value] of tag.matchAll(/\s+([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)) attrs.set(key.toLowerCase(), value)
    if (attrs.get('data-hovercard-type') !== 'issue') continue
    const match = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/([1-9]\d*)\/?(?:[#?][^\s]*)?$/i.exec(attrs.get('href') || '')
    if (!match || match[1].toLowerCase() !== repository.toLowerCase()) continue
    const issue = { repository, number: Number(match[2]) }
    if (validIssue(issue)) issues.set(issue.number, issue)
  }
  return [...issues.values()]
}
