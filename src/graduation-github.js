// The first comparison page may contain many megabytes of patch data after the commit list.
// Stop consuming it once the response prefix forms a complete comparison without "files".
async function comparisonJson(response) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return JSON.parse(text + decoder.decode())
    const start = Math.max(0, text.length - 32)
    text += decoder.decode(value, { stream: true })
    const files = /,\s*"files"\s*:/g
    files.lastIndex = start
    for (let match; (match = files.exec(text));) {
      try {
        const prefix = JSON.parse(text.slice(0, match.index) + '}')
        if (Array.isArray(prefix.commits) && Number.isSafeInteger(prefix.total_commits)) {
          await reader.cancel()
          return prefix
        }
      } catch {
        // A nested field or quoted text can match the marker without ending a comparison.
      }
    }
  }
}

export async function graduationGithub(repository, path, token, request, media = 'application/vnd.github+json') {
  const headers = { Accept: media, 'User-Agent': 'Dify-Contributor-Plaza', 'X-GitHub-Api-Version': '2022-11-28' }
  if (token) headers.Authorization = 'Bearer ' + token
  const response = await request('https://api.github.com/repos/' + repository + '/' + path, {
    headers, redirect: 'manual', signal: AbortSignal.timeout(30000)
  })
  if (!response.ok) {
    const error = new Error('GitHub returned ' + response.status + ' for ' + path)
    error.status = response.status
    const retrySeconds = Number(response.headers.get('Retry-After'))
    const rateReset = Number(response.headers.get('X-RateLimit-Reset')) * 1000
    if (retrySeconds > 0) error.retryAfter = retrySeconds
    else if (response.headers.get('X-RateLimit-Remaining') === '0' && rateReset > Date.now()) {
      error.retryAfter = Math.ceil((rateReset - Date.now()) / 1000)
    }
    error.restart = response.status === 404 || response.status === 422
    throw error
  }
  if (media === 'application/vnd.github.sha') {
    const sha = (await response.text()).trim()
    if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid tag boundary from GitHub')
    return sha
  }
  return path.startsWith('compare/') ? comparisonJson(response) : response.json()
}
