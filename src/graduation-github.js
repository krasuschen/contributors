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

export const graduationBatchSignal = () => AbortSignal.timeout(18000)

function retrySeconds(value) {
  const numeric = Number(value)
  if (Number.isFinite(numeric) && numeric > 0) return Math.ceil(numeric)
  if (!value || /^\s*\d+(?:\.\d+)?\s*$/.test(value)) return 0
  return Math.max(0, Math.ceil((Date.parse(value) - Date.now()) / 1000)) || 0
}

function unavailable(cause) {
  return Object.assign(new Error('GitHub request did not finish', { cause }), { retryAfter: 15 })
}

async function secondaryLimit(response) {
  const reader = response.body?.getReader()
  if (!reader) return false
  const decoder = new TextDecoder()
  let text = ''
  try {
    while (text.length < 4096) {
      const { value, done } = await reader.read()
      if (done) break
      text += decoder.decode(value.subarray(0, 4096 - text.length), { stream: true })
    }
    return /secondary rate limit|rate limit exceeded|abuse detection/i.test(text)
  } finally {
    await reader.cancel().catch(() => {})
  }
}

async function checkGithubResponse(response, endpoint, signal) {
  if (!response.ok) {
    const error = new Error('GitHub returned ' + response.status + ' for ' + endpoint)
    error.status = response.status
    const retry = retrySeconds(response.headers.get('Retry-After'))
    const exhausted = response.headers.get('X-RateLimit-Remaining') === '0'
    const reset = exhausted ? Math.max(0, Math.ceil((Number(response.headers.get('X-RateLimit-Reset')) * 1000 - Date.now()) / 1000)) : 0
    try {
      if (response.status === 429 || (response.status === 403 && (retry || exhausted || await secondaryLimit(response)))) {
        error.rateLimited = true
        error.retryAfter = Math.max(retry, reset || 0) || 60
      } else if (response.status >= 500) {
        error.retryAfter = retry || 15
      }
    } catch (cause) {
      if (signal.aborted || cause.name === 'TimeoutError' || cause.name === 'AbortError') throw unavailable(cause)
      throw cause
    }
    error.restart = response.status === 404 || response.status === 422
    throw error
  }
}

export async function graduationGithub(repository, path, token, request, media = 'application/vnd.github+json', signal = AbortSignal.timeout(30000)) {
  const headers = { Accept: media, 'User-Agent': 'Dify-Contributor-Plaza', 'X-GitHub-Api-Version': '2022-11-28' }
  if (token) headers.Authorization = 'Bearer ' + token
  let response
  try {
    signal.throwIfAborted()
    response = await request('https://api.github.com/repos/' + repository + '/' + path, {
      headers, redirect: 'manual', signal
    })
  } catch (error) {
    throw unavailable(error)
  }
  await checkGithubResponse(response, path, signal)
  try {
    if (media === 'application/vnd.github.sha') {
      const sha = (await response.text()).trim()
      if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid tag boundary from GitHub')
      return sha
    }
    return await (path.startsWith('compare/') ? comparisonJson(response) : response.json())
  } catch (error) {
    if (signal.aborted || error.name === 'TimeoutError' || error.name === 'AbortError') throw unavailable(error)
    throw error
  }
}

export async function graduationCooldown(env, repository) {
  const row = await env.DB.prepare('SELECT retry_until FROM graduation_github_cooldown WHERE repository=?').bind(repository).first()
  return Math.max(0, Math.ceil(((row?.retry_until || 0) - Date.now()) / 1000))
}

function withCooldown(env, repository, read) {
  let cooldown
  let blocked
  return async (...args) => {
    const delay = blocked || await (cooldown ??= graduationCooldown(env, repository))
    if (delay) throw Object.assign(new Error('GitHub rate limit'), { rateLimited: true, retryAfter: delay })
    try {
      return await read(...args)
    } catch (error) {
      if (error.rateLimited) {
        blocked = Math.max(blocked || 0, error.retryAfter)
        await env.DB.prepare(`INSERT INTO graduation_github_cooldown(repository,retry_until) VALUES(?,?)
          ON CONFLICT(repository) DO UPDATE SET retry_until=MAX(retry_until,excluded.retry_until)`)
          .bind(repository, Date.now() + blocked * 1000).run()
      }
      throw error
    }
  }
}

export function graduationRequest(env, repository, request, signal, cooldownKey = repository) {
  return withCooldown(env, cooldownKey, (path, media) =>
    graduationGithub(repository, path, env.GITHUB_TOKEN, request, media, signal))
}

export function graduationGraphqlRequest(env, repository, request, signal) {
  return withCooldown(env, repository, async (query, variables) => {
    const headers = { Authorization: 'Bearer ' + env.GITHUB_TOKEN, 'Content-Type': 'application/json', 'User-Agent': 'Dify-Contributor-Plaza' }
    const response = await request('https://api.github.com/graphql', {
      method: 'POST', headers, body: JSON.stringify({ query, variables }), signal, redirect: 'manual'
    })
    await checkGithubResponse(response, 'graphql', signal)
    const result = await response.json()
    if (result.errors?.length) {
      const limited = result.errors.some(error => error.type === 'RATE_LIMITED' || error.extensions?.code === 'RATE_LIMITED' ||
        /rate limit|abuse detection/i.test(error.message || ''))
      const reset = Math.ceil((Number(response.headers.get('X-RateLimit-Reset')) * 1000 - Date.now()) / 1000)
      if (limited) throw Object.assign(new Error('GitHub GraphQL rate limit'), {
        status: 429, rateLimited: true, retryAfter: Math.max(reset, retrySeconds(response.headers.get('Retry-After')), 60)
      })
      // A removed PR nulls just its alias. The other public PRs in the batch still have data.
      const unresolved = result.errors.every(error => error.type === 'NOT_FOUND' && error.path?.[0] === 'repository' &&
        (error.path.length === 1 ? result.data?.repository === null :
          error.path.length === 2 && result.data?.repository?.[error.path[1]] === null))
      if (!unresolved) {
        const forbidden = result.errors.some(error => error.type === 'FORBIDDEN')
        throw Object.assign(new Error('GitHub GraphQL request failed'), { status: forbidden ? 403 : 502, retryAfter: 30 })
      }
    }
    return result.data
  })
}
