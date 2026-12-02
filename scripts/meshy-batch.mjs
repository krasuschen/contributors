import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { fitMesh } from '../src/meshy.js'
import { cost, identifyPrompt, jobs, previewRequest } from './meshy-plan.mjs'

const endpoint = '/openapi/v2/text-to-3d'
const taskIdPattern = /^[a-z0-9-]{16,64}$/i
const definitivelyRejected = new Set([400, 401, 402, 403, 404, 422, 429])
const assetHosts = new Set(['assets.meshy.ai', 'cdn.meshy.ai'])
const root = fileURLToPath(new URL('../', import.meta.url))
const workbench = resolve(root, '.meshy-workbench')
const models = resolve(root, 'public/models')
const sha256 = data => createHash('sha256').update(data).digest('hex')

class MeshyResponseError extends Error {
  constructor(status) {
    super(`Meshy returned HTTP ${status}`)
    this.status = status
  }
}

export function meshyClient(key) {
  if (!key) throw new Error('Set MESHY_API_KEY for the same workspace as the pilot.')
  return async (path, body) => {
    const response = await fetch(new URL(path, 'https://api.meshy.ai'), {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
      redirect: 'error'
    })
    if (!response.ok) throw new MeshyResponseError(response.status)
    return response.json()
  }
}

function meshyCLIClient() {
  const run = promisify(execFile)
  return async (path, body) => {
    const url = new URL(path, 'https://api.meshy.ai')
    const [, version, resource] = url.pathname.match(/^\/openapi\/(v[12])(\/.*)$/) || []
    if (!version) throw new Error('Unsupported Meshy API path.')
    const args = ['exec', '--yes', '--package', 'meshy-cli@0.8.9', '--', 'meshy', 'api', body ? 'POST' : 'GET', resource, `--${version}`, '--json', '--no-update-check']
    if (url.search) args.push('--params', JSON.stringify(Object.fromEntries(url.searchParams)))
    if (body) args.push('--data', JSON.stringify(body))
    let stdout
    try {
      ({ stdout } = await run('npm', args, { timeout: 45_000, maxBuffer: 8 * 1024 * 1024 }))
    } catch (error) {
      stdout = error.stdout
    }
    let reply
    try {
      reply = JSON.parse(stdout)
    } catch {
      throw new Error('Meshy CLI returned no usable response.')
    }
    if (!reply.ok) {
      const status = reply.error?.http_status ?? reply.error?.details?.http_status
      if (Number.isInteger(status)) throw new MeshyResponseError(status)
      throw new Error(`Meshy CLI request failed (${reply.error?.code || 'unknown error'}).`)
    }
    return reply.result.body
  }
}

export async function findPlazaTasks(request) {
  const matches = new Map()
  const seen = new Set()
  for (let page = 1; page <= 255; page++) {
    const rows = await request(`${endpoint}?page_num=${page}&page_size=100&sort_by=-created_at`)
    if (!Array.isArray(rows)) throw new Error('Meshy task history is unavailable.')
    for (const task of rows) {
      if (task.type !== 'text-to-3d-preview' || !taskIdPattern.test(task.id || '') || seen.has(task.id)) continue
      const job = identifyPrompt(task.prompt)
      if (!job) continue
      seen.add(task.id)
      const candidates = matches.get(job.slot) || []
      candidates.push(task)
      matches.set(job.slot, candidates)
    }
    if (rows.length < 100) return matches
  }
  throw new Error('Meshy task history exceeded the available page range.')
}

async function readManifest() {
  const data = JSON.parse(await readFile(resolve(models, 'meshy-parts.json'), 'utf8'))
  if (!Array.isArray(data)) throw new Error('The Meshy asset manifest is invalid.')
  return data
}

async function submission(work, job) {
  return readFile(resolve(work, `${job.slot}.request.json`), 'utf8').then(JSON.parse).catch(error => {
    if (error.code !== 'ENOENT') throw error
    return null
  })
}

export async function submitPreviews(request, selected, matches, work = workbench) {
  const missing = []
  for (const job of selected) {
    if (matches.has(job.slot)) continue
    if (await submission(work, job)) throw new Error(`${job.slot} has a prior submission that Meshy history did not return. Resolve it before retrying.`)
    missing.push(job)
  }
  if (!missing.length) return []
  const { balance } = await request('/openapi/v1/balance')
  if (!Number.isFinite(balance) || balance < missing.length * cost) {
    throw new Error(`The Meshy balance cannot cover the ${missing.length * cost}-credit batch.`)
  }
  await mkdir(work, { recursive: true })
  const submitted = []
  for (const job of missing) {
    const record = resolve(work, `${job.slot}.request.json`)
    await writeFile(record, JSON.stringify({ submittedAt: new Date().toISOString() }), { flag: 'wx' })
    try {
      const result = await request(endpoint, previewRequest(job))
      if (!taskIdPattern.test(result.result || '')) throw new Error('Meshy returned no task ID.')
      await writeFile(record, JSON.stringify({ id: result.result }))
      submitted.push({ slot: job.slot, id: result.result })
    } catch (error) {
      if (definitivelyRejected.has(error.status)) await rm(record)
      throw new Error(`${job.slot} stopped. ${error.message} Check Meshy task history before retrying the batch.`)
    }
  }
  return submitted
}

export async function inspectGLB(data, rotation = [0, 0, 0], minY) {
  if (data.length < 24 || data.readUInt32LE(0) !== 0x46546c67 || data.readUInt32LE(4) !== 2 || data.readUInt32LE(8) !== data.length) {
    throw new Error('Expected a complete GLB version 2 file.')
  }
  const jsonEnd = 20 + data.readUInt32LE(12)
  if (data.readUInt32LE(16) !== 0x4e4f534a || jsonEnd > data.length) throw new Error('The GLB metadata is invalid.')
  const metadata = JSON.parse(data.toString('utf8', 20, jsonEnd))
  if (metadata.images?.length || metadata.buffers?.some(buffer => buffer.uri !== undefined)) {
    throw new Error('An untextured GLB with embedded geometry is required.')
  }
  const bytes = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  const parsed = await new GLTFLoader().parseAsync(bytes, '')
  const geometry = fitMesh(parsed.scene, rotation, minY)
  geometry.dispose()
}

async function download(request, matches, job, requestedId) {
  const successful = (matches.get(job.slot) || []).filter(task => task.status === 'SUCCEEDED' && (!requestedId || task.id === requestedId))
  if (successful.length !== 1) throw new Error(`Expected one successful Meshy task for ${job.slot}. Supply its ID if more than one exists.`)
  const taskId = successful[0].id
  const stageFile = resolve(workbench, `${job.slot}.glb`)
  const receiptFile = resolve(workbench, `${job.slot}.receipt.json`)
  const previous = await readFile(receiptFile, 'utf8').then(JSON.parse).catch(() => null)
  if (previous?.id === taskId) {
    const existing = await readFile(stageFile).catch(() => null)
    if (existing && previous.sha256 === sha256(existing)) return
  }
  const { model_urls } = await request(`${endpoint}/${taskId}`)
  const url = new URL(model_urls?.glb)
  if (url.protocol !== 'https:' || !assetHosts.has(url.hostname)) throw new Error('Meshy returned an unexpected GLB host.')
  let response
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(60_000), redirect: 'error' })
  } catch {
    throw new Error('The signed Meshy asset URL could not be downloaded.')
  }
  if (!response.ok) throw new Error(`The Meshy asset download returned HTTP ${response.status}.`)
  const data = Buffer.from(await response.arrayBuffer())
  await inspectGLB(data)
  await mkdir(workbench, { recursive: true })
  await writeFile(stageFile, data)
  await writeFile(receiptFile, JSON.stringify({ id: taskId, sha256: sha256(data) }))
  console.log(`Staged ${stageFile}`)
}

async function approve(job, rotation = [0, 0, 0], minY) {
  if (rotation.length !== 3 || rotation.some(value => !Number.isFinite(value))) throw new Error('Specify three finite rotation angles in radians.')
  const file = `${job.slot}.glb`
  const stageFile = resolve(workbench, file)
  const data = await readFile(stageFile)
  const receipt = JSON.parse(await readFile(resolve(workbench, `${job.slot}.receipt.json`), 'utf8'))
  if (!taskIdPattern.test(receipt.id || '') || receipt.sha256 !== sha256(data)) {
    throw new Error('The staged GLB does not match its Meshy download receipt.')
  }
  await inspectGLB(data, rotation, minY)
  const lock = resolve(workbench, 'approve.lock')
  await writeFile(lock, '', { flag: 'wx' })
  try {
    const manifest = await readManifest()
    const entry = { part: job.part, index: job.index, file }
    if (rotation.some(Boolean)) entry.rotation = rotation
    if (minY !== undefined) entry.minY = minY
    const next = [...manifest.filter(current => current.file !== file), entry]
    next.sort((a, b) => a.part.localeCompare(b.part) || a.index - b.index)
    const manifestPath = resolve(models, 'meshy-parts.json')
    await writeFile(resolve(models, `.${file}.tmp`), data)
    await rename(resolve(models, `.${file}.tmp`), resolve(models, file))
    await writeFile(`${manifestPath}.tmp`, JSON.stringify(next, null, 2) + '\n')
    await rename(`${manifestPath}.tmp`, manifestPath)
  } finally {
    await rm(lock)
  }
  console.log(`Installed ${file}`)
}

async function main([command, slot, ...args]) {
  if (command === 'plan') {
    console.log(JSON.stringify(jobs, null, 2))
    return
  }
  const job = jobs.find(item => item.slot === slot)
  if (command === 'approve' && job) {
    if (args.length > 4) throw new Error('Use three rotation angles and an optional normalized trim height.')
    await approve(job, args.length ? args.slice(0, 3).map(Number) : undefined, args[3] === undefined ? undefined : Number(args[3]))
    return
  }
  const batch = slot === 'all' && ['submit', 'download'].includes(command)
  if (!['status', 'submit', 'download'].includes(command) || (command !== 'status' && !job && !batch)) {
    throw new Error('Usage: npm run meshy -- plan | status | submit <slot|all> | download <slot|all> [task-id] | approve <slot> [rx ry rz [minY]]')
  }
  const request = process.env.MESHY_USE_CLI === '1' ? meshyCLIClient() : meshyClient(process.env.MESHY_API_KEY)
  const matches = await findPlazaTasks(request)
  if (command === 'status') {
    for (const item of jobs) {
      const state = matches.get(item.slot)
      const previous = await submission(workbench, item)
      console.log(`${item.slot.padEnd(9)} ${state?.map(task => `${task.status} ${task.id}`).join(', ') || (previous ? `UNCONFIRMED ${previous.id || ''}` : 'MISSING')}`)
    }
  }
  if (command === 'download') {
    if (job) {
      await download(request, matches, job, args[0])
    } else {
      const ready = jobs.filter(item => matches.get(item.slot)?.some(task => task.status === 'SUCCEEDED'))
      for (let i = 0; i < ready.length; i += 4) {
        await Promise.all(ready.slice(i, i + 4).map(item => download(request, matches, item).catch(error => {
          throw new Error(`${item.slot}: ${error.message}`)
        })))
      }
      console.log(`Staged ${ready.length} of ${jobs.length} slots.`)
    }
  }
  if (command === 'submit') {
    if (slot !== 'hair-0' && !(await readManifest()).some(entry => entry.file === 'hair-0.glb')) {
      throw new Error('Install the reviewed pilot before submitting other slots.')
    }
    const submitted = await submitPreviews(request, job ? [job] : jobs, matches)
    for (const task of submitted) console.log(`Submitted ${task.slot} ${task.id}`)
    if (!submitted.length) console.log('Meshy already has tasks for the requested slots.')
  }
}

if (import.meta.main) {
  await main(process.argv.slice(2)).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
