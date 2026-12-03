import { githubId } from './github.js'

// Aggregation is shared by the Node snapshot generator and the resumable Worker.
export function createTally(previous = {}) {
  return {
    totalCommits: previous.totalCommits ?? null,
    countedCommits: previous.countedCommits ?? 0,
    unattributedCommits: previous.unattributedCommits ?? 0,
    botCommits: previous.botCommits ?? 0,
    contributors: new Map((previous.contributors || []).map(item => {
      const key = githubId(item.githubId) ? 'id:' + item.githubId : item.login.toLowerCase()
      return [key, item]
    }))
  }
}

export function addCommits(tally, commits, recordSha) {
  for (const commit of commits) {
    if (!/^[a-f0-9]{40}$/i.test(commit.sha)) throw new Error('Missing commit SHA')
    recordSha(commit.sha)
    const author = commit.author
    if (author?.type === 'Bot' || /\[bot\]$/i.test(author?.login || '')) {
      tally.botCommits++
    } else if (author?.type !== 'User' || !author.login) {
      tally.unattributedCommits++
    } else {
      tally.countedCommits++
      const loginKey = author.login.toLowerCase()
      const id = githubId(author.id)
      const key = id ? 'id:' + id : loginKey
      // A pre-upgrade checkpoint can still contain counts keyed by login.
      const legacy = tally.contributors.get(loginKey)
      const contributor = tally.contributors.get(key) ?? legacy
        ?? { login: author.login, count: 0, url: commit.html_url }
      if (id) {
        if (legacy && legacy !== contributor) contributor.count += legacy.count
        contributor.githubId = id
        contributor.login = author.login
        tally.contributors.delete(loginKey)
      }
      contributor.count++
      tally.contributors.set(key, contributor)
    }
  }
  return tally.countedCommits + tally.botCommits + tally.unattributedCommits
}

export function addComparisonPage(tally, comparison, recordSha) {
  tally.totalCommits ??= comparison.total_commits
  if (!Number.isSafeInteger(tally.totalCommits) || tally.totalCommits < 0 ||
      tally.totalCommits !== comparison.total_commits || !Array.isArray(comparison.commits)) {
    throw new Error('Unexpected total in GitHub comparison')
  }
  const processed = addCommits(tally, comparison.commits, recordSha)
  if (processed === tally.totalCommits) return true
  if (!comparison.commits.length || processed > tally.totalCommits) throw new Error('Incomplete GitHub comparison')
  return false
}

export function snapshotFromTally(repository, entry, tally) {
  const { base, tag, baseSha, headSha } = entry
  const compareUrl = base === null
    ? 'https://github.com/' + repository + '/commits/' + encodeURIComponent(tag)
    : 'https://github.com/' + repository + '/compare/' + encodeURIComponent(base) + '...' + encodeURIComponent(tag)
  const contributors = [...tally.contributors.values()].sort((a, b) =>
    b.count - a.count || a.login.toLowerCase().localeCompare(b.login.toLowerCase(), 'en')
  )
  return { repository, base, tag, baseSha, headSha, compareUrl, totalCommits: tally.totalCommits,
    countedCommits: tally.countedCommits, unattributedCommits: tally.unattributedCommits, botCommits: tally.botCommits, contributors }
}
