import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { graduationDataPath, snapshotPath } from '../src/graduation-data.js'
import { releaseDirectoryPath, releasePhotosPath, validPhotoEntries, validPreparedPhoto, validReleaseDirectory } from '../src/graduation-assets.js'
import { createTally, addComparisonPage, snapshotFromTally } from '../src/graduation-compare.js'
import { graduationGithub } from '../src/graduation-github.js'
import { featuredTags, graduationDirectory, photoReleases, releaseBase, releasePullRequests } from '../src/graduation-releases.js'

const manifestPath = diskPath(releasePhotosPath)
const directoryPath = diskPath(releaseDirectoryPath)
const deployment = 'https://contributor.langgenius.app/'
const shaPattern = /^[a-f0-9]{40}$/i

async function github(repository, path, media) {
  try {
    return await graduationGithub(repository, path, process.env.GITHUB_TOKEN, fetch, media, AbortSignal.timeout(30000))
  } catch (error) {
    throw new Error(path + ': ' + error.message, { cause: error })
  }
}

async function compare(repository, base, tag, baseSha, headSha) {
  const range = baseSha + '...' + headSha
  const tally = createTally()
  const seen = new Set()
  for (let page = 1; ; page++) {
    const comparison = await github(repository, 'compare/' + range + '?per_page=100&page=' + page)
    const complete = addComparisonPage(tally, comparison, sha => {
      if (seen.has(sha)) throw new Error('Repeated SHA in GitHub comparison')
      seen.add(sha)
    })
    if (complete) break
  }
  const snapshot = snapshotFromTally(repository, { base, tag, baseSha, headSha }, tally)
  console.log(tag + ': ' + snapshot.contributors.length + ' contributors, ' + tally.countedCommits + ' attributed commits, ' + tally.totalCommits + ' total')
  return snapshot
}

async function writeJson(output, data) {
  await mkdir(dirname(output), { recursive: true })
  const temp = output + '.' + randomUUID() + '.tmp'
  try {
    await writeFile(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
    await rename(temp, output)
  } finally {
    await rm(temp, { force: true })
  }
}

async function readCached(output) {
  try {
    return JSON.parse(await readFile(output, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
    return null
  }
}

const resolved = new Map()
function resolveRef(repository, ref) {
  const key = repository + ':' + ref
  if (!resolved.has(key)) {
    resolved.set(key, github(repository, 'commits/' + encodeURIComponent(ref)).then(commit => {
      if (!shaPattern.test(commit.sha)) throw new Error('Invalid GitHub commit SHA for ' + ref)
      return commit.sha
    }))
  }
  return resolved.get(key)
}

function diskPath(relativeUrl) {
  return join('public', decodeURIComponent(relativeUrl))
}

async function completeCache(repository, manifest) {
  if (!validPhotoEntries(manifest, repository)) return false
  for (const entry of manifest.releases) {
    if (!validPreparedPhoto(await readCached(diskPath(snapshotPath(entry))), repository, entry)) return false
  }
  return true
}

async function discover(repository, previous, { deploy = false } = {}) {
  // Listing release metadata (not commits) across pages also handles backfilled release dates.
  const releases = new Map()
  for (let page = 1; ; page++) {
    const batch = await github(repository, 'releases?per_page=100&page=' + page)
    if (!Array.isArray(batch)) throw new Error('Invalid release list from GitHub')
    for (const item of batch) releases.set(item.tag_name, item)
    if (batch.length < 100) break
  }
  for (const historical of featuredTags) {
    if (!releases.has(historical) && !releases.has('v' + historical)) {
      const item = await github(repository, 'releases/tags/' + historical, 'application/vnd.github.full+json')
      releases.set(item.tag_name, item)
    }
  }
  const all = [...releases.values()]
  const selected = photoReleases(all)
  if (!selected.length) throw new Error('No stable published releases in ' + repository)
  const previousEntries = previous?.repository === repository && Array.isArray(previous.releases)
    ? previous.releases.filter(entry => snapshotPath(entry)) : []
  const previousTags = new Map(previousEntries.map(entry => [entry.tag, entry]))
  const manifest = []
  const updates = []
  for (const item of selected) {
    const tag = item.tag_name
    const release = item.body_html ? item : await github(repository, 'releases/tags/' + encodeURIComponent(tag), 'application/vnd.github.full+json')
    const base = releaseBase(repository, release, all)
    const entry = { tag, base, publishedAt: release.published_at, prs: releasePullRequests(repository, release) }
    const [baseSha, headSha] = await Promise.all([resolveRef(repository, base), resolveRef(repository, tag)])
    const old = previousTags.get(tag)
    const priorPath = old ? snapshotPath(old) : graduationDataPath(tag)
    const cached = await readCached(diskPath(priorPath))
    if (deploy || old || cached) entry.snapshot = graduationDataPath(tag, baseSha, headSha)
    if (cached?.baseSha === baseSha && cached.headSha === headSha && validPreparedPhoto(cached, repository, entry)) {
      if (deploy && snapshotPath(entry) !== priorPath) updates.push({ output: diskPath(snapshotPath(entry)), data: cached })
      if (!deploy && !old?.snapshot) delete entry.snapshot
    } else {
      const data = await compare(repository, base, tag, baseSha, headSha)
      if (!validPreparedPhoto(data, repository, entry)) throw new Error('Invalid generated snapshot for ' + tag)
      updates.push({ output: diskPath(snapshotPath(entry)), data })
    }
    manifest.push(entry)
  }
  const next = { repository, releases: manifest }
  if (deploy) next.generatedAt = new Date().toISOString()
  const directory = deploy ? graduationDirectory(repository, all) : null
  if (directory && !directoryCoversPhotos(directory, next, repository)) throw new Error('Invalid release directory')
  // All network work completes before changing public files. Each write is atomic.
  for (const { output, data } of updates) await writeJson(output, data)
  if (!isDeepStrictEqual(previous, next)) await writeJson(manifestPath, next)
  if (deploy) {
    if (!isDeepStrictEqual(await readCached(directoryPath), directory)) await writeJson(directoryPath, directory)
  }

  const nextTags = new Set(manifest.map(item => item.tag))
  for (const old of previousEntries) {
    if (!nextTags.has(old.tag)) await rm(diskPath(snapshotPath(old)), { force: true })
  }
}

function directoryCoversPhotos(directory, manifest, repository) {
  if (!validReleaseDirectory(directory, repository) || !validPhotoEntries(manifest, repository)) return false
  const entries = new Map(directory.releases.map(item => [item.tag, item.base]))
  return manifest.releases.some(entry => entry.tag === directory.releases[0].tag) &&
    manifest.releases.every(entry => entries.get(entry.tag) === entry.base)
}

async function downloadCache(repository) {
  async function download(path) {
    const response = await fetch(new URL(path, deployment), {
      redirect: 'error', signal: AbortSignal.timeout(8000)
    })
    return response.ok && response.headers.get('Content-Type')?.includes('json') ? response.json() : null
  }
  const [manifest, directory] = await Promise.all([download(releasePhotosPath), download(releaseDirectoryPath)])
  if (!directoryCoversPhotos(directory, manifest, repository)) return null
  const snapshots = await Promise.all(manifest.releases.map(async entry => {
    const path = snapshotPath(entry)
    const data = await download(path)
    return { path, data, valid: validPreparedPhoto(data, repository, entry) }
  }))
  if (snapshots.some(snapshot => !snapshot.valid)) return null
  for (const { path, data } of snapshots) await writeJson(diskPath(path), data)
  await writeJson(manifestPath, manifest)
  await writeJson(directoryPath, directory)
  return manifest
}

async function prepareDeployment(repository, previous) {
  const localDirectory = await readCached(directoryPath)
  let backup = directoryCoversPhotos(localDirectory, previous, repository) &&
    await completeCache(repository, previous) ? previous : null
  if (!backup) {
    try {
      backup = await downloadCache(repository)
    } catch (error) {
      console.warn('Previous deployment cache unavailable:', error.message)
    }
  }
  const backupDirectory = backup ? await readCached(directoryPath) : null
  try {
    await discover(repository, backup || previous, { deploy: true })
  } catch (error) {
    if (!backup || !await completeCache(repository, backup)) throw error
    await writeJson(manifestPath, backup)
    await writeJson(directoryPath, backupDirectory)
    console.warn('Using the last verified release directory and photos:', error.message)
  }
}

async function ensurePhotos(mode) {
  const repository = 'langgenius/dify'
  const previous = await readCached(manifestPath)
  if (mode === '--deploy') return prepareDeployment(repository, previous)
  if (mode !== '--refresh' && await completeCache(repository, previous)) return
  if (mode === '--check') throw new Error('Missing or invalid graduation photo cache')
  await discover(repository, previous)
}

const args = process.argv.slice(2)
if (!args.length || (args.length === 1 && ['--check', '--refresh', '--deploy'].includes(args[0]))) {
  await ensurePhotos(args[0])
} else {
  const [repository, base, tag, output] = args
  if (args.length !== 4 || !/^[\w.-]+\/[\w.-]+$/.test(repository) || !base || !tag || !output) {
    throw new Error('Usage: node scripts/release-photo.mjs [--check | --refresh | --deploy | OWNER/REPO BASE_REF RELEASE_REF OUTPUT.json]')
  }
  const [baseSha, headSha] = await Promise.all([resolveRef(repository, base), resolveRef(repository, tag)])
  await writeJson(output, await compare(repository, base, tag, baseSha, headSha))
}
