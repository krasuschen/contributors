// The note follows the same 1200 × 700 projection as the walkers and cottage.
export function tossPullRequest(ctx, record, person, [doorX, doorY]) {
  const fromX = person.x + (person.flip ? -1 : 1) * person.h * 0.23
  const fromY = person.feet - person.h * 0.4
  const dx = doorX - fromX, dy = doorY - fromY
  const distance = Math.hypot(dx, dy)
  const lift = Math.min(160, 54 + distance * 0.12) + Math.random() * 18
  const flightTime = 1.25 + Math.min(0.5, distance / 1050)
  const arrivalTime = 0.4
  const label = '#' + record.number
  const paperWidth = 35 + label.length * 12
  let age = 0

  function yAt(t) { return fromY + dy * t - 4 * lift * t * (1 - t) }

  function paint() {
    const t = Math.min(1, age / flightTime)
    ctx.save()
    if (t < 1) {
      const x = fromX + dx * t, y = yAt(t)
      const tail = Math.max(0, t - 0.10)
      const mid = (tail + t) / 2
      ctx.beginPath()
      ctx.moveTo(fromX + dx * tail, yAt(tail))
      ctx.quadraticCurveTo(fromX + dx * mid, 2 * yAt(mid) - (yAt(tail) + y) / 2, x, y)
      ctx.lineWidth = 3
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#6788e4aa'
      ctx.stroke()

      ctx.translate(x, y)
      ctx.rotate(Math.sin(t * Math.PI * 2) * Math.sign(dx) * 0.16)
      const scale = Math.min(1, 0.38 + t * 4.8, 0.16 + (1 - t) * 5.1)
      ctx.scale(scale, scale)
      const left = -paperWidth / 2, right = paperWidth / 2
      ctx.beginPath()
      ctx.moveTo(left, -15)
      ctx.lineTo(right - 9, -15)
      ctx.lineTo(right, -6)
      ctx.lineTo(right, 15)
      ctx.lineTo(left, 15)
      ctx.closePath()
      ctx.fillStyle = '#fff'
      ctx.fill()
      ctx.strokeStyle = '#3456cf'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(right - 9, -15)
      ctx.lineTo(right - 9, -6)
      ctx.lineTo(right, -6)
      ctx.fillStyle = '#dce8ff'
      ctx.fill()
      ctx.stroke()
      // The three nodes echo the pull request icon on the cottage's records.
      ctx.fillStyle = '#3456cf'
      ctx.beginPath()
      ctx.moveTo(left + 8, -5)
      ctx.lineTo(left + 8, 5)
      ctx.moveTo(left + 17, 5)
      ctx.quadraticCurveTo(left + 18, -5, left + 12, -5)
      ctx.stroke()
      for (const [x, y] of [[8, -5], [8, 5], [17, 5]]) {
        ctx.beginPath()
        ctx.arc(left + x, y, 2.5, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold 20px ui-monospace, monospace'
      ctx.fillStyle = '#192957'
      ctx.fillText(label, 7, 1)
    } else {
      const progress = Math.min(1, (age - flightTime) / arrivalTime)
      ctx.globalAlpha = 1 - progress
      ctx.beginPath()
      ctx.ellipse(doorX, doorY, 10 + 17 * progress, 5 + 11 * progress, 0.25, 0, Math.PI * 2)
      ctx.strokeStyle = '#3456cf'
      ctx.lineWidth = 2.5
      ctx.stroke()
    }
    ctx.restore()
  }

  return {
    record,
    paint,
    get thrower() { return age < 0.5 ? person : null },
    get lean() { return 0.16 * Math.sign(dx) * Math.sin(Math.PI * age / 0.5) },
    advance(seconds) {
      const wasFlying = age < flightTime
      age += seconds
      return wasFlying && age >= flightTime
    },
    get finished() { return age >= flightTime + arrivalTime }
  }
}
