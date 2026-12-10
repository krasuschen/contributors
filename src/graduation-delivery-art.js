import { drawPRBlock } from './graduation-photo-blocks.js'
import { paintIssueAction, paintIssueProp } from './graduation-issue-props.js'
import { featuredIssue, issueEncounter, issueLabel } from './graduation-issue-links.js'

const paperColors = ['#0033ff', '#8eb4ff', '#fff', '#587af0']

// The dot in a circle is GitHub's issue glyph. Keep it distinct from the PR stamped on the cube.
export function drawIssueMark(ctx, x, y, r) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.lineWidth = r * .3
  ctx.strokeStyle = '#2345b6'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, r * .30, 0, Math.PI * 2)
  ctx.fillStyle = '#2345b6'
  ctx.fill()
}

function drawIssueTag(ctx, issue, count, kind, repository, x, y, cubeWidth, t) {
  const label = 'Issue ' + issueLabel(issue, repository) + (count > 1 ? ' +' + (count - 1) : '')
  ctx.save()
  ctx.globalAlpha = Math.min(1, t * 9, (1 - t) * 9)
  ctx.font = '600 16px system-ui, sans-serif'
  const w = Math.min(235, ctx.measureText(label).width + 34)
  const left = Math.max(4, Math.min(ctx.canvas.width - w - 4, x + cubeWidth * .46 + 9))
  const top = Math.max(4, y - 34)
  ctx.beginPath()
  ctx.moveTo(x + cubeWidth * .35, y - 3)
  ctx.lineTo(left + 12, top + 18)
  ctx.lineWidth = 1.6
  ctx.strokeStyle = '#637dcb'
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.roundRect(left, top, w, 24, 12)
  ctx.fill()
  ctx.stroke()
  if (kind) paintIssueProp(ctx, kind, left + 12, top + 12, 8)
  else drawIssueMark(ctx, left + 12, top + 12, 5.6)
  ctx.fillStyle = '#183879'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(label, left + 23, top + 12, w - 30)
  ctx.restore()
}

// A short burst of paper from the mail slot marks the last receipt of a round.
export function drawCottageConfetti(ctx, [x, y], progress) {
  ctx.save()
  ctx.globalAlpha = Math.min(1, progress * 12, (1 - progress) * 5)
  for (let i = 0; i < 20; i++) {
    const spread = (i * 89 % 271) - 135
    const rise = 185 + i * 31 % 135
    ctx.save()
    ctx.translate(x + spread * progress, y - rise * progress + 210 * progress * progress)
    ctx.rotate(i + progress * (i % 2 ? 5 : -5))
    ctx.fillStyle = paperColors[i % paperColors.length]
    ctx.fillRect(-4, -2, 8, 4)
    ctx.restore()
  }
  ctx.restore()
}

// All positions use the plaza's 1200 × 700 projection, including the queue head.
export function tossPullRequest(ctx, record, person, [doorX, doorY], head, duration, repository, turn = 0) {
  const facing = person.flip ? -1 : 1
  let handX = person.x + facing * person.h * .23
  let handY = person.feet - person.h * .4
  const handWidth = Math.min(30, Math.max(17, person.h * .38))
  const handHeight = handWidth / 1.33
  const start = head && { x: head.x, y: head.y, w: head.w, h: head.h, tilt: head.tilt ?? 0 }
  const blue = head?.blue ?? true
  const distance = Math.hypot(doorX - handX, doorY - handY)
  const lift = Math.min(160, 54 + distance * .12) + Math.random() * 18
  const landing = duration ?? (1.25 + Math.min(.5, distance / 1050) + (start ? .30 : 0))
  const pickupTime = start ? Math.min(.30, landing * .22) : 0
  const flightTime = landing - pickupTime
  const arrivalTime = .4
  const actionTime = Math.min(1.15, landing)
  let age = 0, lastIssues, issue, kind
  function updateIssues(issues) {
    if (issues !== lastIssues) {
      lastIssues = issues
      issue = featuredIssue(issues, turn)
      kind = issueEncounter(issue)
    }
  }
  updateIssues(record.issues)

  function paint(issues = record.issues) {
    updateIssues(issues)
    if (kind && age < actionTime) paintIssueAction(ctx, kind, person, age / actionTime)
    if (age < pickupTime) {
      const t = age / pickupTime
      const blend = t * t * (3 - 2 * t)
      const x = start.x + (handX - start.x) * blend
      const y = start.y + (handY - start.y) * blend - Math.sin(Math.PI * t) * person.h * .09
      drawPRBlock(ctx, record.number, x, y, start.w + (handWidth - start.w) * blend,
        start.h + (handHeight - start.h) * blend, start.tilt * (1 - blend), blue)
      return
    }
    ctx.save()
    if (age < landing) {
      const t = (age - pickupTime) / flightTime
      const dx = doorX - handX
      const yAt = fraction => handY + (doorY - handY) * fraction - 4 * lift * fraction * (1 - fraction)
      const x = handX + dx * t, y = yAt(t)
      const tail = Math.max(0, t - .10)
      const mid = (tail + t) / 2
      ctx.beginPath()
      ctx.moveTo(handX + dx * tail, yAt(tail))
      ctx.quadraticCurveTo(handX + dx * mid, 2 * yAt(mid) - (yAt(tail) + y) / 2, x, y)
      ctx.lineWidth = 3
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#6788e4aa'
      ctx.stroke()

      const scale = 1 + 1.6 * Math.sin(Math.PI * t) - .80 * t * t
      const tilt = Math.sin(t * Math.PI * 2) * Math.sign(dx) * .16
      drawPRBlock(ctx, record.number, x, y, handWidth * scale, handHeight * scale, tilt, blue)
      if (issue) drawIssueTag(ctx, issue, issues.length, kind, repository, x, y, handWidth * scale, t)
    } else {
      const progress = Math.min(1, (age - landing) / arrivalTime)
      ctx.globalAlpha = 1 - progress
      ctx.beginPath()
      ctx.ellipse(doorX, doorY, 10 + 17 * progress, 5 + 11 * progress, .25, 0, Math.PI * 2)
      ctx.strokeStyle = '#3456cf'
      ctx.lineWidth = 2.5
      ctx.stroke()
    }
    ctx.restore()
  }

  return {
    record,
    paint,
    get thrower() { return age < Math.max(pickupTime + .5, kind ? actionTime : 0) ? person : null },
    get hop() {
      const t = age / actionTime
      return kind === 'stomp' && t < .62 ? Math.sin(Math.PI * t / .62) * person.h * .30 : 0
    },
    get lean() {
      return .16 * Math.sign(doorX - handX) * Math.sin(Math.PI * Math.max(0, age - pickupTime) / .5)
    },
    advance(seconds) {
      const wasFlying = age < landing
      if (age < pickupTime) {
        // Follow the walking hand during the pickup, then freeze the launch position.
        handX = person.x + facing * person.h * .23
        handY = person.feet - person.h * .4
      }
      age += seconds
      return wasFlying && age >= landing
    },
    get finished() { return age >= landing + arrivalTime }
  }
}
