import { contributionIndex, normalizeLogin } from '../src/github.js'

const [site, ...known] = process.argv.slice(2)
if (!site) throw new Error('Usage: npm run launch:check -- <site-url> [known-github-login ...]')
const origin = new URL(site).origin
const repository = process.env.SOURCE_REPOSITORY || 'langgenius/dify'
const usernames = known.length ? known : ['crazywoola']

async function get(path) {
  const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(20_000) })
  if (!response.ok) throw new Error(`${response.status} while fetching ${path}`)
  return response
}

const [page, data, roster] = await Promise.all([get('/'), get('/data/contributions.json'), get('/api/claims')])
const markup = await page.text()
const imageUrl = markup.match(/<meta property="og:image" content="([^"]+)"/)?.[1]
if (!imageUrl || new URL(imageUrl).origin !== origin || !markup.includes(`<meta name="twitter:image" content="${imageUrl}">`)) {
  throw new Error('The homepage is missing an absolute social preview on the site hostname')
}
const image = await get(imageUrl)
if (!image.headers.get('Content-Type')?.startsWith('image/jpeg')) throw new Error('The social preview must be a JPEG')
await image.body?.cancel()

const index = contributionIndex(await data.json(), repository)
if (index?.complete !== true) throw new Error(`The contribution snapshot for ${repository} is missing or incomplete`)
const updated = Date.parse(index.generatedAt)
if (!Number.isFinite(updated) || Date.now() - updated > 36 * 60 * 60 * 1000) throw new Error('The contribution snapshot is more than 36 hours old or has an invalid timestamp')
for (const username of usernames) {
  const login = normalizeLogin(username).toLowerCase()
  if (!login || !Object.hasOwn(index.contributors, login)) throw new Error(`Known contributor missing from the snapshot: ${username}`)
}
const claims = await roster.json()
const expected = process.env.EXPECTED_PUBLISHED_LOGIN?.toLowerCase()
if (!Array.isArray(claims) || (expected && !claims.some(claim => claim.login.toLowerCase() === expected))) {
  throw new Error('The published roster is unavailable or missing the expected contributor')
}
console.log(`Share preview and ${usernames.length} known contributor lookup(s) verified. Published figures: ${claims.length}. Snapshot updated ${index.generatedAt}.`)
