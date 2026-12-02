// Coordinates describe the entire photograph, independent of its display size.
const width = 1800
const height = 1040
const tileWidth = 144
const tileHeight = 168
const atlasColumns = 8
const atlasCount = 48

export function spriteIndex(login, index = 0) {
  let hash = 2166136261
  for (const character of String(login || index).toLowerCase()) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  }
  return (hash >>> 0) % atlasCount
}

// Front rows fill first. Inside a row, the nearest available seat to its
// center fills first, with equal-distance seats taken from left to right.
function arrange(contributors) {
  if (!contributors.length) return []
  const rowCount = Math.max(1, Math.round(Math.sqrt(contributors.length / 3.35)))
  const sizes = Array.from({length: rowCount}, () => Math.floor(contributors.length / rowCount))
  for (let i = 0; i < contributors.length % rowCount; i++) sizes[rowCount - 1 - i]++
  // An odd front row puts the first author on the photograph's centerline.
  if (rowCount > 1 && sizes[0] % 2 === 0) { sizes[0]--; sizes[rowCount - 1]++ }
  const frontY = 905
  const backY = rowCount === 1 ? frontY : Math.max(346, frontY - (rowCount - 1) * 145)
  let index = 0
  return sizes.map((size, row) => {
    const depth = row / Math.max(1, rowCount - 1)
    const baseline = frontY - (frontY - backY) * depth
    const pitch = Math.min(205, 1575 / (Math.max(...sizes) - 0.45)) * (1 - .10 * depth)
    const h = Math.min(266, pitch * 1.75, rowCount > 1 ? (frontY - backY) / (rowCount - 1) * 1.35 : 280)
    const seats = Array.from({length: size}, (_, col) => {
      const offset = col - (size - 1) / 2
      return {col,offset,x: width / 2 + offset * pitch, y: baseline - 18 * (2 * offset / Math.max(1,size)) ** 2,
        h, row, depth}
    }).sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset) || a.offset - b.offset)
    for (const seat of seats) {
      seat.index = index
      seat.person = contributors[index++]
    }
    return {baseline, depth, seats}
  })
}

function gradient(c, y, end, top, bottom) {
  const paint = c.createLinearGradient(0,y,0,end)
  paint.addColorStop(0,top)
  paint.addColorStop(1,bottom)
  return paint
}

function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
  c.fill()
}

function text(c, content, x, y, font, color, align = 'left', limit) {
  c.font = font
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'middle'
  if (limit) c.fillText(content,x,y,limit)
  else c.fillText(content,x,y)
}

function bunting(c, start, end) {
  const curve = t => [start+(end-start)*t, 24+158*t*(1-t)]
  c.beginPath()
  for(let i=0;i<=30;i++){
    const [x,y]=curve(i/30)
    if (!i) c.moveTo(x,y)
    else c.lineTo(x,y)
  }
  c.strokeStyle='#6274a484'
  c.lineWidth=2
  c.stroke()
  const colors=['#b2a2f1','#ffbf91','#6582e8','#fcf3db','#7fb8b9']
  for(let i=1;i<11;i++) {
    const t=i/12
    const [x,y]=curve(t)
    const [u,v]=curve(t+0.034)
    c.fillStyle=colors[i%colors.length]
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineTo((x+u)/2+4,(y+v)/2+18);c.closePath();c.fill()
  }
}

function sky(c, snapshot) {
  c.fillStyle=gradient(c,0,height,'#d6eaff','#f4eeff')
  c.fillRect(0,0,width,height)
  const light=c.createRadialGradient(920,210,10,920,210,870)
  light.addColorStop(0,'#fff5e8e0');light.addColorStop(1,'#ffefd900')
  c.fillStyle=light;c.fillRect(0,0,width,height)
  for (const [x,y,rx,ry] of [[300,192,130,14],[424,181,83,11],[1510,250,125,10],[1620,244,90,11]]) {
    ellipse(c,x,y,rx,ry,'#ffffff64')
  }
  bunting(c,-75,540)
  bunting(c,1260,1875)
  c.fillStyle='#b9cdee'
  c.beginPath();c.moveTo(0,342);c.bezierCurveTo(190,241,360,320,580,355)
  c.bezierCurveTo(790,389,1005,285,1200,316);c.bezierCurveTo(1440,365,1560,254,1800,283)
  c.lineTo(width,height);c.lineTo(0,height);c.fill()
  c.fillStyle='#d6ddf5'
  c.beginPath();c.moveTo(0,382);c.bezierCurveTo(242,290,398,375,650,410)
  c.bezierCurveTo(970,454,1210,298,1510,352);c.quadraticCurveTo(1720,391,1800,357)
  c.lineTo(width,height);c.lineTo(0,height);c.fill()

  const tag = (snapshot.tag || '').replace(/^v/,'')
  text(c,'D I F Y   /   C O N T R I B U T O R S',width/2,56,'bold 17px Menlo, monospace','#465981','center')
  text(c,'Class of '+tag,width/2,128,'italic 79px Georgia, serif','#283b6c','center',1100)
  c.strokeStyle='#7284a9';c.lineWidth=2
  c.beginPath();c.moveTo(858,191);c.lineTo(888,191);c.moveTo(912,191);c.lineTo(942,191);c.stroke()
  ellipse(c,900,191,3,3,'#6479ae')
}

// Each riser has gently curved corners and a lip. Its rear edge sits behind
// the preceding row, and feet land on the top plane rather than its fascia.
function riser(c, row, topWidth) {
  const {baseline:y,depth} = row
  const floorY = y + 21
  const left=(width-topWidth)/2, right=width-left
  const lip=18+ (1-depth)*9
  const path=()=>{
    c.beginPath();c.moveTo(left,floorY-25)
    c.quadraticCurveTo(width/2,floorY+21,right,floorY-25)
  }
  path()
  c.lineTo(right,floorY-25+lip)
  c.quadraticCurveTo(width/2,floorY+21+lip,left,floorY-25+lip)
  c.closePath()
  c.fillStyle=gradient(c,floorY-22,floorY+lip+4,'#8b9ed2','#a8b9df')
  c.fill()
  path()
  c.lineTo(right-61,y-79)
  c.quadraticCurveTo(width/2,y-47,left+61,y-79)
  c.closePath()
  c.fillStyle=gradient(c,y-80,floorY+5,'#d6ddf5','#ecf1fa')
  c.fill()
  path();c.strokeStyle='#eff4ff';c.lineWidth=3;c.stroke()
}

function paintPerson(c, sprites, seat, selected) {
  const {x,y,h,person,index} = seat
  const w=h*tileWidth/tileHeight
  ellipse(c,x+1,y-1,w*.29,h*.043,'#5a65863b')
  if (selected) {
    c.lineWidth=4
    c.strokeStyle='#134bff'
    c.beginPath();c.ellipse(x,y-2,w*.38,h*.056,0,0,Math.PI*2);c.stroke()
  }
  const tile = spriteIndex(person.login,index)
  c.drawImage(sprites,(tile%atlasColumns)*tileWidth,Math.floor(tile/atlasColumns)*tileHeight,tileWidth,tileHeight,
    x-w/2,y-h*(165/168),w,h)
}

function selection(c, seat) {
  const label='@'+seat.person.login
  c.font='bold 22px "Helvetica Neue", sans-serif'
  const w=Math.min(420,c.measureText(label).width+30)
  const x=Math.max(w/2+10,Math.min(width-w/2-10,seat.x))
  const y=seat.y+17
  c.fillStyle='#284fe7'
  c.beginPath();c.roundRect(x-w/2,y-2,w,32,16);c.fill()
  text(c,label,x,y+14,'bold 22px "Helvetica Neue", sans-serif','#fff','center',w-17)
}

const defaultSnapshot = {tag:'1.0.0',base:'0.15.3',repository:'langgenius/dify'}

// sprites is a decoded 1152×1008 atlas. hit() accepts normalized coordinates.
// draw() takes contributors in descending commit count, already tie-broken.
export function createPhotoStage(canvas, sprites, snapshot = defaultSnapshot) {
  canvas.width=width
  canvas.height=height
  let source=[]
  let rows=[]
  let flat=[]
  function paint(target,selectedIndex,download) {
    const c=target.getContext('2d')
    c.save()
    c.scale(target.width/width,target.height/height)
    sky(c,snapshot)
    const floor=gradient(c,300,985,'#c4d2ef','#c6cdeb')
    c.fillStyle=floor
    c.beginPath();c.moveTo(0,490);c.quadraticCurveTo(width/2,359,width,465)
    c.lineTo(width,height);c.lineTo(0,height);c.fill()
    const orderedRows=[...rows].reverse()
    for (const row of orderedRows) {
      const stageWidth=1670+(1-row.depth)*105
      riser(c,row,stageWidth)
      for (const seat of row.seats) paintPerson(c,sprites,seat,seat.index===selectedIndex)
    }
    if (flat[selectedIndex]) selection(c,flat[selectedIndex])
    const rule=973
    c.fillStyle='#f6f6f0';c.fillRect(0,rule,width,height-rule)
    c.fillStyle='#a8b3bf';c.fillRect(0,rule,width,1)
    const total=source.reduce((sum,p)=>sum+p.count,0)
    text(c,source.length+' 位作者   /   '+total+' 次提交',46,1008,'bold 23px "PingFang SC", sans-serif','#283846')
    const base=snapshot.base || defaultSnapshot.base
    const tag=snapshot.tag || defaultSnapshot.tag
    const repo=snapshot.repository || defaultSnapshot.repository
    text(c,download?'github.com/'+repo+'/compare/'+base+'...'+tag:repo+'   /   '+base+' → '+tag,
      width-46,1008,'19px Menlo, monospace','#384b5c','right',800)
    c.restore()
  }
  function draw(contributors, selectedIndex = -1) {
    if (source!==contributors) {
      source=contributors
      rows=arrange(source)
      flat=rows.flatMap(row=>row.seats)
    }
    paint(canvas,selectedIndex,false)
  }
  function hit(normalizedX,normalizedY) {
    const x=normalizedX*width, y=normalizedY*height
    for (const seat of flat) {
      const h=seat.h,w=h*tileWidth/tileHeight
      const top=seat.y-h*(165/168)
      if (Math.abs(x-seat.x)<=w*.31 && y>=top+.016*h && y<=seat.y+.012*h) return seat.index
    }
    return -1
  }
  async function exportPng() {
    const output=document.createElement('canvas')
    output.width=width*2;output.height=height*2
    paint(output,-1,true)
    return await new Promise((resolve,reject)=>output.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG 导出失败')),'image/png'))
  }
  return {draw,hit,exportPng}
}
