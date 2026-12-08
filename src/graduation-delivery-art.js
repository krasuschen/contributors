import { drawPRBlock } from './graduation-photo-blocks.js'

const paperColors = ['#0033ff', '#8eb4ff', '#fff', '#587af0']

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
export function tossPullRequest(ctx, record, person, [doorX, doorY], head, duration) {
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
  let age = 0

  function paint() {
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
    get thrower() { return age < pickupTime + .5 ? person : null },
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
