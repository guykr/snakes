import { palette } from './art.js'

const tau = 2 * Math.PI

export function replayCamera(shot, base, w, h) {
  const { player, hit, zoom, impact } = shot
  const side = Math.min(w, h)
  // Frame the struck section, even for a bite far behind the head.
  const distance = Math.hypot(hit.x - player.x, hit.y - player.y)
  const follow = Math.min(1, (side * 0.33) / (base * Math.max(1, distance)))
  const focus = (1 - zoom) * follow
  const age = Math.max(0, impact)
  const kick = Math.sin(Math.min(Math.PI, age * 18))
  const close = Math.min(5, Math.max(2, (side * 0.1) / (player.radius * base)))
  const z = base * (1 + zoom * (close - 1)) * (1 + kick * 0.11 - age * 0.26)
  return {
    z,
    x: hit.x + (player.x - hit.x) * focus + (kick * Math.cos(age * 95) * side * 0.012) / z,
    y: hit.y + (player.y - hit.y) * focus + (kick * Math.sin(age * 95) * side * 0.009) / z,
  }
}

// Screen-space light streaks and shards stay crisp at every layer and zoom.
export function replayEffects(c, shot, w, h) {
  const { zoom, impact, rewinding, player, time } = shot
  const side = Math.min(w, h)
  const [, light, bright] = palette[player.color]
  c.save()
  c.translate(w / 2, h / 2)
  const shade = c.createRadialGradient(0, 0, side * 0.17, 0, 0, side * 0.8)
  shade.addColorStop(0, '#04092100')
  shade.addColorStop(1, '#02041be8')
  c.fillStyle = shade
  c.fillRect(-w / 2, -h / 2, w, h)
  c.globalCompositeOperation = 'lighter'
  c.save()
  c.globalAlpha = rewinding ? 0.44 : 0.08 + zoom * 0.28
  for (let i = 0; i < 86; i++) {
    c.rotate(2.4)
    const d = side * (0.29 + ((i * 0.391 + time * 0.76) % 1) * 0.53)
    const length = side * (0.12 + (i % 7) * 0.035)
    const ray = c.createLinearGradient(d, 0, d + length, 0)
    ray.addColorStop(0, i % 3 ? '#79bfff' : bright)
    ray.addColorStop(1, '#4781ff00')
    c.fillStyle = ray
    c.beginPath()
    c.moveTo(d, 0)
    c.lineTo(d + length, -side * 0.005)
    c.lineTo(d + length, side * 0.005)
    c.fill()
  }
  c.restore()
  if (impact >= 0 && impact < 0.7) {
    const u = impact / 0.7
    const spread = 1 - (1 - u) ** 3
    const flash = c.createRadialGradient(0, 0, 0, 0, 0, side * 0.5)
    flash.addColorStop(0, '#ffffff')
    flash.addColorStop(0.32, bright)
    flash.addColorStop(1, bright + '00')
    c.globalAlpha = (1 - u) ** 9
    c.fillStyle = flash
    c.fillRect(-side / 2, -side / 2, side, side)
    c.globalAlpha = (1 - u) ** 2
    c.lineWidth = side * 0.009 * (1 - u)
    c.strokeStyle = light
    c.beginPath()
    c.arc(0, 0, side * (0.03 + 0.51 * spread), 0, tau)
    c.stroke()
    for (let i = 0; i < 50; i++) {
      c.rotate(2.4)
      c.save()
      c.translate(side * spread * (0.14 + (i % 11) * 0.043), 0)
      c.rotate(i + u * 4)
      c.scale(side * (1 - u) * (0.005 + (i % 4) * 0.003), side * (1 - u) * 0.007)
      c.globalAlpha = 1 - u
      c.fillStyle = [light, bright, '#fff', '#ffbf43'][i % 4]
      c.beginPath()
      c.moveTo(-2, 0)
      c.lineTo(1, -1)
      c.lineTo(0.5, 1)
      c.fill()
      c.restore()
    }
  }
  c.restore()
}
