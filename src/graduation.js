import './graduation-view.js'
import './style.css'
import './graduation.css'
import { createPhotoStage, spriteIndex } from './graduation-stage.js'
import { createGraduationAtlas, drawPortrait } from './graduation-atlas.js'
import { graduationDataPath, graduationReleases } from './graduation-data.js'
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
let sprites
let request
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
  if (sprites) drawPortrait(portrait, sprites, spriteIndex(member.login, index))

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

function clearRelease(tag) {
  stage = null
  snapshot = null
  selected = 0
  download.disabled = true
  search.disabled = true
  search.value = ''
  list.scrollTop = 0
  list.replaceChildren()
  selection.hidden = true
  get('summary').textContent = `Dify v${tag}`
  for (const id of ['total', 'method', 'name', 'position']) get(id).textContent = ''
  for (const id of ['release-link', 'compare', 'commit']) get(id).removeAttribute('href')
  canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
  portrait.getContext('2d')?.clearRect(0, 0, portrait.width, portrait.height)
  status.textContent = '正在加载版本名册…'
}

function showRoster(data) {
  snapshot = data
  const { base, tag, repository, contributors } = data
  get('release-link').href = `https://github.com/${repository}/releases/tag/${encodeURIComponent(tag)}`
  get('compare').href = data.compareUrl
  get('summary').textContent = `Dify v${tag} · ${contributors.length} 位提交作者，${data.countedCommits} 次可归属提交`
  get('total').textContent = `${contributors.length} 人`
  get('method').textContent = `从 ${base} 到 ${tag} 共 ${data.totalCommits} 条提交，其中 ${data.botCommits} 条来自机器人，${data.unattributedCommits} 条未关联到个人账号。按本版提交数降序，从前排中央向两侧、再向后排安排站位。`

  ranks = []
  ties = new Map()
  contributors.forEach(({ count }, index) => {
    const tied = index > 0 && contributors[index - 1].count === count
    ranks.push(tied ? ranks[index - 1] : index + 1)
    ties.set(count, (ties.get(count) || 0) + 1)
  })
  renderRows()
  search.disabled = contributors.length === 0
  selection.hidden = contributors.length === 0
  selectMember(0)
}

async function switchRelease(tag) {
  request?.abort()
  request = new AbortController()
  const { signal } = request
  clearRelease(tag)
  let data
  try {
    const response = await fetch(new URL(graduationDataPath(tag), document.baseURI), { signal })
    if (!response.ok) throw new Error('Missing release snapshot')
    data = await response.json()
    if (data?.tag !== tag || !Array.isArray(data.contributors)) throw new Error('Invalid release snapshot')
  } catch {
    if (signal.aborted) return
    const retry = document.createElement('button')
    retry.type = 'button'
    retry.className = 'text-button'
    retry.textContent = '重新加载'
    retry.addEventListener('click', () => switchRelease(tag), { once: true })
    status.replaceChildren(`未能加载 v${tag} 的版本名册。 `, retry)
    return
  }
  if (signal.aborted) return
  showRoster(data)
  status.textContent = sprites ? '' : '正在生成公仔合影…'

  const atlas = await atlasReady
  if (signal.aborted) return
  if (!atlas) {
    status.textContent = '当前浏览器无法绘制公仔，可在名册中查看提交记录。'
    return
  }
  sprites = atlas.sheet
  stage = createPhotoStage(canvas, sprites, data)
  if (data.contributors.length) selectMember(selected)
  else stage.draw(data.contributors)
  status.textContent = atlas.simplified ? '当前浏览器使用二维公仔合影。' : ''
  download.disabled = false
}

release.addEventListener('change', () => switchRelease(release.value))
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
    if (stage === active) saveFile(png, `dify-v${tag}-class-photo.png`)
  } catch {
    if (stage === active) status.textContent = '合影导出失败，请重试。'
  } finally {
    if (stage === active) download.disabled = false
  }
})

for (const { tag } of graduationReleases) release.add(new Option(`v${tag}`, tag))
release.value = (graduationReleases.find(({ tag }) => tag === '1.0.0') || graduationReleases[0]).tag
switchRelease(release.value)
