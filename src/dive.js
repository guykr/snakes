import { FLOAT_SECONDS, LAYER_GRACE } from './world.js'

const tau = 2 * Math.PI
function smooth(t) {
  t = Math.min(1, Math.max(0, t))
  return t * t * (3 - 2 * t)
}

// The camera follows a little later than the snake. Both are back at
// normal scale before the entry shield expires. Pausing freezes layerGrace.
export function diveFrame(player, from) {
  if (!from || from >= player.layer || player.dead || !player.layerGrace) return null
  const u = (LAYER_GRACE - player.layerGrace) / 0.95
  if (u >= 1) return null
  const camera = smooth((u - 0.32) / 0.68)
  // Ease the already-visible blue silhouettes into perspective so the
  // first frame lines up with the view just before the threshold.
  const zoom = 1 / (1 + 0.8 * (smooth(u / 0.32) - camera))
  return {
    from,
    u,
    zoom,
    surface: 1 / (1 - 0.78 * smooth((u - 0.15) / 0.85)),
    opacity: 1 - smooth(u / 0.74),
    // Project the live trail into depth. Delay the tail by up to 0.3s.
    scaleAt(distance) {
      const delay = 0.32 * Math.min(1, distance / (player.radius * 12))
      const depth = smooth((u - delay) / 0.42)
      return 1 / (zoom * (1 + 0.8 * (depth - camera)))
    },
  }
}

// On a repeller launch the old field falls away as the head rises first.
export function liftFrame(player, from) {
  if (!player.floatLeft || player.dead || from !== player.layer + 1) return null
  const u = (FLOAT_SECONDS - player.floatLeft) / 0.7
  if (u >= 1) return null
  const zoom = 1 + 0.14 * Math.sin(Math.PI * u)
  return {
    from, u, zoom,
    surface: 1 - 0.55 * smooth(u),
    opacity: 1 - smooth(u / 0.8),
    scaleAt(distance) {
      const delay = 0.22 * Math.min(1, distance / (player.radius * 12))
      const arc = Math.sin(Math.PI * smooth((u - delay) / 0.78))
      return (1 + 0.45 * arc) / zoom
    },
  }
}

// The leading edge follows the same ease-out as the physical wave. Keep
// the origin fixed on the field as the camera follows the diving snake.
export function drawImpact(c, wave, zoom) {
  const { x, y, progress: u, range } = wave
  const r = range * (1 - (1 - u) ** 2)
  c.save()
  c.translate(x, y)
  c.globalAlpha *= 1 - u * u
  c.lineCap = 'round'
  c.beginPath()
  c.arc(0, 0, r, 0, tau)
  c.lineWidth = (18 - 12 * u) / zoom
  c.strokeStyle = '#24deff47'
  c.stroke()
  c.lineWidth = (3 - 2 * u) / zoom
  c.strokeStyle = '#dfffff'
  c.stroke()
  c.beginPath()
  for (let i = 0; i < 20; i++) {
    const a = i * tau / 20
    const end = r * (1.03 + 0.16 * Math.sin(i * 5) ** 2)
    c.moveTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92)
    c.lineTo(Math.cos(a) * end, Math.sin(a) * end)
  }
  c.strokeStyle = '#85faff'
  c.stroke()
  c.restore()
}

// A wake of bubbles and concentric waves rushes past the camera.
// Work in screen pixels so a late-game dive costs the same as the first.
export function drawWake(c, u, radius, span) {
  const strength = Math.sin(Math.PI * u)
  const outer = Math.max(radius * 4, span * 0.64)
  c.save()
  c.globalAlpha = strength
  const wash = c.createRadialGradient(0, 0, 0, 0, 0, outer)
  wash.addColorStop(0, '#000f41b0')
  wash.addColorStop(0.32, '#0b87dd70')
  wash.addColorStop(0.7, '#283eac40')
  wash.addColorStop(1, '#18287500')
  c.fillStyle = wash
  c.fillRect(-outer, -outer, 2 * outer, 2 * outer)
  c.lineCap = 'round'
  for (let i = 0; i < 3; i++) {
    const t = (u - i * 0.14) / 0.72
    if (t <= 0 || t >= 1) continue
    const r = radius + (outer - radius) * t * t
    c.globalAlpha = Math.sin(Math.PI * t) * strength
    c.beginPath()
    c.arc(0, 0, r, 0, tau)
    c.lineWidth = 7 + 12 * t
    c.strokeStyle = '#4cbcff38'
    c.stroke()
    c.lineWidth = 1.5 + t
    c.strokeStyle = '#8aeaffac'
    c.stroke()
    c.strokeStyle = '#ecffff'
    for (let j = 0; j < 4; j++) {
      const a = i * 2.3 + (j * tau) / 4 + t
      c.beginPath()
      c.arc(0, 0, r + 4, a, a + 0.25)
      c.stroke()
    }
  }
  for (let i = 0; i < 44; i++) {
    const t = (u * 1.3 + i * 0.137) % 1
    const a = i * 2.4
    const dx = Math.cos(a),
      dy = Math.sin(a)
    const r = radius + t * t * outer
    c.globalAlpha = strength * Math.sin(Math.PI * t)
    c.strokeStyle = '#aff7ff'
    c.beginPath()
    if (i % 3) {
      const tail = r - 0.09 * outer * t * t
      c.moveTo(dx * tail, dy * tail)
      c.lineTo(dx * r, dy * r)
      c.lineWidth = 1 + t * 2
    } else {
      c.arc(dx * r, dy * r, 1 + 6 * t, 0, tau)
      c.lineWidth = 1.5
      c.fillStyle = '#49c6ff70'
      c.fill()
    }
    c.stroke()
  }
  c.restore()
}
