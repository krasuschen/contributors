import { repositoryPattern } from './github.js'
import { graduationGithub } from './graduation-github.js'
import { changelogBase, releaseBase, stablePhotoReleases } from './graduation-releases.js'

const day = 24 * 60 * 60 * 1000
const leaseDuration = 5 * 60 * 1000

async function discover(repository, token, request) {
  const byTag = new Map()
  for (let page = 1; ; page++) {
    const records = await graduationGithub(repository, 'releases?per_page=100&page=' + page, token, request)
    if (!Array.isArray(records)) throw new Error('Invalid release list from GitHub')
    for (const release of records) {
      const { tag_name, published_at, updated_at, prerelease, draft } = release
      // Keep the official range without retaining large release notes or assets across pages.
      byTag.set(tag_name, { tag_name, published_at, updated_at, prerelease, draft, base: changelogBase(repository, release) })
    }
    if (records.length < 100) break
  }
  const stable = stablePhotoReleases([...byTag.values()])
  const releases = stable.map(item => ({
    tag: item.tag_name,
    base: item.base || releaseBase(repository, item, stable, { allowInitial: true }),
    publishedAt: item.published_at,
    updatedAt: item.updated_at || item.published_at
  }))
  return { repository, releases }
}

function readCatalog(row) {
  if (row.body !== null) return JSON.parse(row.body)
  const now = Date.now()
  const retryAfter = row.locked_until > now ? 2 : Math.max(1, Math.ceil((row.refresh_after - now) / 1000))
  throw Object.assign(new Error('Release catalog is not ready'), { retryAfter })
}

export async function getGraduationCatalog(env, { refresh = false, fetch: request = fetch } = {}) {
  const repository = env.SOURCE_REPOSITORY || 'langgenius/dify'
  if (!repositoryPattern.test(repository)) throw new Error('Invalid source repository')
  const now = Date.now()
  const db = env.DB
  const read = db.prepare('SELECT body, refresh_after, locked_until FROM graduation_release_catalog WHERE repository=?').bind(repository)
  const cached = await read.first()
  const force = refresh && cached?.body != null
  if (cached && (cached.locked_until > now || (!force && cached.refresh_after > now))) return readCatalog(cached)

  // A single visitor fills even a completely empty database. Peers serve the last
  // complete directory or retry briefly while the initial directory is being fetched.
  const owner = crypto.randomUUID()
  const claim = await db.prepare(`INSERT INTO graduation_release_catalog(repository,owner,locked_until)
    VALUES(?,?,?) ON CONFLICT(repository) DO UPDATE SET owner=excluded.owner,locked_until=excluded.locked_until
    WHERE locked_until<=? AND (refresh_after<=? OR ?) RETURNING body`)
    .bind(repository, owner, now + leaseDuration, now, now, force ? 1 : 0).first()
  if (!claim) return readCatalog(await read.first())

  let catalog
  try {
    catalog = await discover(repository, env.GITHUB_TOKEN, request)
  } catch (error) {
    console.warn({ event: 'graduation_catalog_refresh_failed', message: error.message })
    const fallback = claim.body === null ? 30 : 300
    const seconds = Math.max(1, Math.min(3600, Math.ceil(error.retryAfter || fallback)))
    await db.prepare(`UPDATE graduation_release_catalog SET owner=NULL,locked_until=0,refresh_after=?
      WHERE repository=? AND owner=? RETURNING repository`).bind(Date.now() + seconds * 1000, repository, owner).first()
    return readCatalog(await read.first())
  }
  const finished = Date.now()
  const saved = await db.prepare(`UPDATE graduation_release_catalog SET body=?,checked_at=?,refresh_after=?,owner=NULL,locked_until=0
    WHERE repository=? AND owner=? RETURNING repository`)
    .bind(JSON.stringify(catalog), finished, finished + day, repository, owner).first()
  return saved ? catalog : readCatalog(await read.first())
}
