import './graduation-view.js'
import './style.css'
import './graduation.css'
import { createPhotoStage, spriteIndex } from './graduation-stage.js'
import { createGraduationAtlas, drawPortrait } from './graduation-atlas.js'
import { loadGraduationManifest, loadGraduationSnapshot, observeGraduationManifest, resolveGraduationRelease, snapshotPath, versionLabel } from './graduation-data.js'
import { saveFile } from './share.js'

const get = id => document.getElementById(id)
const canvas = get('stage')
const portrait = document.querySelector('.portrait')
const selection = document.querySelector('.graduation-selection')
const list = get('list')
const search = get('search')
const release = get('release')
const download = get('download')
const status = get('status')

const atlasReady = createGraduationAtlas(new URL('./', document.baseURI).href).catch(() => null)
const releaseDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long', timeZone: 'UTC' })
const loadedSnapshots = new Map()
const visitedReleases = new Map()
let directory
let displayedEntry
let pending
let atlas
let snapshot
let stage
let selected = 0
let ranks = []
let ties = new Map()

function renderRows() {
  const query = search.value.trim().replace(/^@/, '').toLowerCase()
  const rows = []
  for (const [index, { login, count }] of snapshot.contributors.entries()) {
    if (!login.toLowerCase().includes(query)) continue
    const row = document.createElement('button')
    row.type = 'button'
    row.className = 'roster-figure member'
    row.dataset.index = String(index)
    row.setAttribute('aria-label', `@${login}，${count} 次提交，排名第 ${ranks[index]}`)
    row.setAttribute('aria-pressed', String(index === selected))
    for (const [tag, text] of [['span', ranks[index]], ['strong', login], ['b', count]]) {
      const cell = document.createElement(tag)
      cell.textContent = text
      row.append(cell)
    }
    rows.push(row)
  }
  if (!rows.length) {
    const empty = document.createElement('p')
    empty.className = 'empty'
    empty.textContent = query ? '没有找到这个用户名。' : '这个版本没有可归属的提交。'
    rows.push(empty)
  }
  list.replaceChildren(...rows)
}

function selectMember(index, locate = false) {
  const member = snapshot?.contributors[index]
  if (!member) return
  selected = index
  const rank = ties.get(member.count) > 1 ? '并列第' : '第'
  get('name').textContent = `@${member.login}`
  get('position').textContent = `${member.count} 次提交 · ${rank} ${ranks[index]} 名`
  get('commit').href = member.url
  if (atlas) drawPortrait(portrait, atlas.sheet, spriteIndex(member.login, index))

  if (locate && search.value) {
    search.value = ''
    renderRows()
  }
  for (const row of list.querySelectorAll('.member')) {
    const active = Number(row.dataset.index) === index
    row.setAttribute('aria-pressed', String(active))
    if (active && locate) {
      list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top
        - (list.clientHeight - row.clientHeight) / 2
    }
  }
  stage?.draw(snapshot.contributors, index)
}

function showReleaseNotes(entry) {
  const { repository, tag, contributors, countedCommits } = snapshot
  get('release-link').href = `https://github.com/${repository}/releases/tag/${encodeURIComponent(tag)}`
  const date = releaseDate.format(new Date(entry.publishedAt))
  get('summary').textContent = `Dify ${versionLabel(tag)} · ${date}发布 · ${contributors.length} 位提交作者，${countedCommits} 次可归属提交`
  const prs = entry.prs || []
  const links = prs.map(({ number, url }) => {
    const link = document.createElement('a')
    link.href = url
    link.textContent = `#${number}`
    return link
  })
  get('release-pr-links').replaceChildren(...links.flatMap(link => [link, ' ']))
  get('release-pr-count').textContent = `发布说明提到的 PR（${prs.length}）`
  get('release-prs').hidden = !prs.length
}

function showRoster(data, entry) {
  const login = snapshot?.contributors[selected]?.login.toLowerCase()
  const sameRelease = snapshot?.tag === data.tag && snapshot?.repository === data.repository
  const scroll = sameRelease ? list.scrollTop : 0
  if (!sameRelease) {
    search.value = ''
    get('release-prs').open = false
  }
  stage = null
  download.disabled = true
  snapshot = data
  displayedEntry = entry
  const { base, tag, contributors } = data
  showReleaseNotes(entry)
  get('compare').href = data.compareUrl
  get('total').textContent = `${contributors.length} 人`
  get('method').textContent = `从 ${base} 到 ${tag} 共 ${data.totalCommits} 条提交，其中 ${data.botCommits} 条来自机器人，${data.unattributedCommits} 条未关联到个人账号。按本版提交数降序，从前排中央向两侧、再向后排安排站位。`

  ranks = []
  ties = new Map()
  contributors.forEach(({ count }, index) => {
    const tied = index > 0 && contributors[index - 1].count === count
    ranks.push(tied ? ranks[index - 1] : index + 1)
    ties.set(count, (ties.get(count) || 0) + 1)
  })
  selected = Math.max(0, contributors.findIndex(member => member.login.toLowerCase() === login))
  renderRows()
  list.scrollTop = scroll
  search.disabled = contributors.length === 0
  selection.hidden = contributors.length === 0
  if (contributors.length) selectMember(selected)
}

function retryStatus(message, action) {
  const retry = document.createElement('button')
  retry.type = 'button'
  retry.className = 'text-button'
  retry.textContent = '重新加载'
  retry.addEventListener('click', action, { once: true })
  status.replaceChildren(message + ' ', retry)
}

function photoStatus() {
  if (atlas === undefined) return '正在生成公仔合影…'
  if (!atlas) return '当前浏览器无法绘制公仔，可在名册中查看提交记录。'
  return atlas.simplified ? '当前浏览器使用二维公仔合影。' : ''
}

function paintPhoto() {
  if (!snapshot || !atlas) return
  stage = createPhotoStage(canvas, atlas.sheet, snapshot)
  if (snapshot.contributors.length) selectMember(selected)
  else stage.draw(snapshot.contributors)
  download.disabled = false
}

function syncOptions(entry, pinned) {
  const options = [['', `跟随最新版本（${versionLabel(directory.releases[0].tag)}）`]]
  for (const { tag } of directory.releases) options.push([tag, versionLabel(tag)])
  if (pinned && !options.some(([tag]) => tag === entry.tag)) options.push([entry.tag, versionLabel(entry.tag)])
  if (options.length !== release.length || options.some(([tag, label], i) =>
    release.options[i].value !== tag || release.options[i].text !== label)) {
    release.replaceChildren(...options.map(([value, label]) => new Option(label, value)))
  }
  release.disabled = false
  release.value = pinned ? entry.tag : ''
}

async function selectFromUrl() {
  if (!directory?.releases.length) return
  const url = new URL(location.href)
  const requested = url.searchParams.get('release')
  const entry = resolveGraduationRelease(directory.releases, requested, visitedReleases)
  if (requested && requested !== entry.tag) {
    url.searchParams.set('release', entry.tag)
    history.replaceState(null, '', url)
  }
  syncOptions(entry, Boolean(requested))
  const { repository } = directory
  const path = snapshotPath(entry)
  const key = JSON.stringify([repository, entry.base, path])
  if (pending?.key === key) {
    // The release notes can change while the same snapshot is being fetched.
    pending.entry = entry
    return
  }
  pending?.controller.abort()
  pending = null
  if (snapshot?.repository === repository && snapshot.base === entry.base && snapshotPath(displayedEntry) === path) {
    if (JSON.stringify(entry) !== JSON.stringify(displayedEntry)) {
      displayedEntry = entry
      showReleaseNotes(entry)
    }
    visitedReleases.set(entry.tag, entry)
    if (status.querySelector('button')) status.textContent = photoStatus()
    return
  }
  const job = { key, entry, controller: new AbortController() }
  pending = job
  if (!snapshot) status.textContent = '正在加载版本名册…'
  try {
    const data = loadedSnapshots.get(key) || await loadGraduationSnapshot(entry, repository, job.controller.signal)
    if (pending !== job) return
    loadedSnapshots.set(key, data)
    visitedReleases.set(entry.tag, job.entry)
    // A deployment can promote a bundled snapshot to an immutable URL
    // without changing its contents. Keep the existing list and canvas then.
    if (snapshot?.tag === data.tag && JSON.stringify(snapshot) === JSON.stringify(data)) {
      displayedEntry = job.entry
      showReleaseNotes(displayedEntry)
    } else {
      showRoster(data, job.entry)
      paintPhoto()
    }
    status.textContent = photoStatus()
  } catch {
    if (pending !== job) return
    const message = snapshot
      ? `未能更新 ${versionLabel(entry.tag)}，当前显示 ${versionLabel(snapshot.tag)} 的版本名册。`
      : `未能加载 ${versionLabel(entry.tag)} 的版本名册。`
    retryStatus(message, selectFromUrl)
  } finally {
    if (pending === job) pending = null
  }
}

release.addEventListener('change', () => {
  const url = new URL(location.href)
  if (release.value) url.searchParams.set('release', release.value)
  else url.searchParams.delete('release')
  history.pushState(null, '', url)
  selectFromUrl()
})
window.addEventListener('popstate', selectFromUrl)
search.addEventListener('input', () => { if (snapshot) renderRows() })
list.addEventListener('click', event => {
  const row = event.target.closest('.member')
  if (row) selectMember(Number(row.dataset.index))
})
canvas.addEventListener('click', event => {
  if (!stage) return
  const bounds = canvas.getBoundingClientRect()
  const index = stage.hit((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height)
  if (index >= 0) selectMember(index, true)
})
download.addEventListener('click', async () => {
  const active = stage
  if (!active) return
  const tag = snapshot.tag
  download.disabled = true
  try {
    const png = await active.exportPng()
    if (stage === active) saveFile(png, `dify-${versionLabel(tag)}-class-photo.png`)
  } catch {
    if (stage === active) status.textContent = '合影导出失败，请重试。'
  } finally {
    if (stage === active) download.disabled = false
  }
})

async function loadDirectory() {
  if (!directory) status.textContent = '正在加载版本列表…'
  let next
  try {
    next = await loadGraduationManifest()
  } catch {
    if (!directory) retryStatus('未能加载版本列表。', refreshDirectory)
    return
  }
  if (!next.releases.length) {
    if (!directory) status.textContent = '暂时没有可查看的版本合影。'
    return
  }
  if (directory && directory.repository !== next.repository) visitedReleases.clear()
  directory = next
  // Resolve against the current URL; the user may have switched during fetch.
  selectFromUrl()
}

atlasReady.then(result => {
  atlas = result
  if (snapshot) {
    paintPhoto()
    if (!status.querySelector('button')) status.textContent = photoStatus()
  }
})

const refreshDirectory = observeGraduationManifest(loadDirectory, document, window)
refreshDirectory()
