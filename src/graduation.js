import './graduation.css'
import { createPhotoStage, spriteIndex } from '../docs/design/graduation-stage.js'
import { saveFile } from './share.js'
import { createGraduationAtlas, drawPortrait } from './graduation-atlas.js'

const snapshots = Object.values(import.meta.glob('../docs/design/release-photo-*.json', {
  eager: true, import: 'default'
})).sort((a,b) => a.tag.localeCompare(b.tag,'en',{numeric:true}))
const get = id => document.getElementById(id)
const canvas = get('stage')
const list = get('list')
const search = get('search')
const release = get('release')
const download = get('download')
const status = get('status')
const portrait = document.querySelector('.portrait')
const atlasReady = createGraduationAtlas(new URL('./', document.baseURI).href).catch(() => null)
let sprites
let stage
let snapshot
let selected = 0
let ranks = []
let ties = new Map()

function renderRows() {
  const query = search.value.trim().replace(/^@/,'').toLowerCase()
  const rows = []
  snapshot.contributors.forEach(({login,count},index) => {
    if (!login.toLowerCase().includes(query)) return
    const row = document.createElement('button')
    row.type = 'button'
    row.className = 'member'
    row.dataset.index = String(index)
    row.setAttribute('aria-label',login+'，'+count+' 次提交，排名第 '+ranks[index])
    row.setAttribute('aria-pressed',String(index === selected))
    for (const [tag,text] of [['span',ranks[index]],['strong',login],['b',count]]) {
      const cell = document.createElement(tag)
      cell.textContent = text
      row.append(cell)
    }
    rows.push(row)
  })
  if (!rows.length) {
    const empty = document.createElement('p')
    empty.className = 'empty'
    empty.textContent = '没有找到这个用户名。'
    rows.push(empty)
  }
  list.replaceChildren(...rows)
}
function selectMember(index,locate=false) {
  const member = snapshot.contributors[index]
  if (!member) return
  selected = index
  get('name').textContent = '@'+member.login
  const prefix = ties.get(member.count)>1 ? '并列第 ' : '第 '
  get('position').textContent = member.count+' 次提交 · '+prefix+ranks[index]+' 名'
  get('commit').href = member.url
  const tile = spriteIndex(member.login,index)
  if (sprites) drawPortrait(portrait,sprites,tile)
  if (locate && search.value) {
    search.value = ''
    renderRows()
  }
  for (const row of list.querySelectorAll('.member')) row.setAttribute('aria-pressed',String(Number(row.dataset.index) === index))
  if (locate) {
    const row = list.querySelector('[aria-pressed="true"]')
    if (row) list.scrollTop += row.getBoundingClientRect().top-list.getBoundingClientRect().top-(list.clientHeight-row.clientHeight)/2
  }
  stage?.draw(snapshot.contributors,index)
}
async function switchRelease(tag) {
  const next = snapshots.find(item => item.tag === tag)
  snapshot = next
  download.disabled = true
  stage = undefined
  status.textContent = sprites ? '' : '正在生成公仔合影…'
  search.value = ''
  list.scrollTop = 0
  release.value = next.tag
  get('release-link').href = 'https://github.com/'+next.repository+'/releases/tag/'+encodeURIComponent(tag)
  get('compare').href = next.compareUrl
  get('summary').textContent = 'Dify v'+tag+' · '+next.contributors.length+' 位提交作者，'+next.countedCommits+' 次可归属提交'
  get('total').textContent = next.contributors.length+' 人'
  get('method').textContent = '从 '+next.base+' 到 '+tag+' 共 '+next.totalCommits+' 条提交，其中 '+next.botCommits+' 条来自机器人，'+next.unattributedCommits+' 条未关联到个人账号。按本版提交数降序，从前排中央向两侧、再向后排安排站位。'
  const ordered = next.contributors
  ranks = []
  ties = new Map()
  ordered.forEach(({count},index) => {
    ranks.push(index && ordered[index-1].count === count ? ranks[index-1] : index+1)
    ties.set(count,(ties.get(count)||0)+1)
  })
  selected = 0
  renderRows()
  selectMember(0)
  const atlas = await atlasReady
  if (next !== snapshot) return
  if (!atlas) {
    status.textContent = '当前浏览器无法绘制公仔，可在名册中查看提交记录。'
    return
  }
  sprites = atlas.sheet
  status.textContent = atlas.simplified ? '当前浏览器使用二维公仔合影。' : ''
  stage = createPhotoStage(canvas,sprites,next)
  selectMember(selected)
  download.disabled = false
}

release.addEventListener('change',() => switchRelease(release.value))
search.addEventListener('input',renderRows)
list.addEventListener('click',event => {
  const row = event.target.closest('.member')
  if (row) selectMember(Number(row.dataset.index))
})
canvas.addEventListener('click',event => {
  if (!stage) return
  const rect = canvas.getBoundingClientRect()
  const index = stage.hit((event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height)
  if (index >= 0) selectMember(index,true)
})
download.addEventListener('click',async () => {
  const active = stage
  const tag = snapshot.tag
  download.disabled = true
  try {
    const png = await active.exportPng()
    saveFile(png,'dify-v'+tag+'-class-photo.png')
  } catch {
    status.textContent = '合影导出失败，请重试。'
  } finally {
    if (stage === active) download.disabled = false
  }
})
for (const {tag} of snapshots) release.add(new Option('v'+tag,tag))
switchRelease(snapshots.find(item=>item.tag==='1.0.0')?.tag || snapshots[0].tag)
