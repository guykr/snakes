import { SPACE } from './world.js'
import { deathRecap } from './recap.js'

const history = 1.2
const hold = 0.48
const rewind = 0.32
const mix = (a, b, u) => a + (b - a) * u
const clamp = (v) => Math.min(1, Math.max(0, v))
const smooth = (v) => v * v * (3 - 2 * v)

// Store only drawing data. Even giant coils have a fixed sample budget.
// Copy coordinates because landing waves can move the entire live path.
function capture(s) {
  const { x, y, angle, radius, style, color, boost, effects, magnetMultiplier, growthMultiplier } = s
  const last = s.path.length - 1
  const count = Math.min(768, last)
  const points = new Float32Array(2 * (count + 1))
  for (let i = 0; i <= count; i++) {
    const p = s.path[Math.round(i * last / (count || 1))]
    points[2 * i] = p.x
    points[2 * i + 1] = p.y
  }
  return {
    x, y, angle, radius, style, color, boost, dead: s.dead, effects: { ...effects }, magnetMultiplier,
    growthMultiplier, points, spacing: count ? SPACE * last / count : SPACE,
  }
}

function interpolate(a, b, u) {
  const delta = b.angle - a.angle
  const path = []
  for (let i = 0; i < a.points.length; i += 2) {
    // Align samples from the head when a meal has lengthened the trail.
    const j = Math.max(0, i + b.points.length - a.points.length)
    path.push({
      x: mix(a.points[i], b.points[j], u),
      y: mix(a.points[i + 1], b.points[j + 1], u),
    })
  }
  return {
    ...a, path,
    x: mix(a.x, b.x, u), y: mix(a.y, b.y, u),
    angle: a.angle + Math.atan2(Math.sin(delta), Math.cos(delta)) * u,
  }
}

export class DeathReplay {
  frames = []

  record(world) {
    const { player, time, tick } = world
    const last = this.frames.at(-1)
    if (last?.layer !== player.layer || last.player !== player || time - last.time > 0.06) {
      this.frames.length = 0
      this.hit = null
    } else if (tick % 6 && !player.dead) return

    const snakes = new Map()
    const reach = world.viewRadius + 3 * player.radius
    for (const s of world.snakes) {
      if (s.layer !== player.layer) continue
      const r = reach + 3 * s.radius
      if (
        s !== player &&
        (s.maxX < player.minX - r || s.minX > player.maxX + r ||
          s.maxY < player.minY - r || s.minY > player.maxY + r)
      ) continue
      snakes.set(s, capture(s))
    }
    if (player.dead) {
      this.hit = deathRecap(world, world.events)
      // World.step has already removed deaths, including both heads in a tie.
      for (const { type, snake } of world.events) {
        if (type === 'death' && snake.layer === player.layer) snakes.set(snake, capture(snake))
      }
      // An intervening meal may have promoted the killer on the same tick.
      const killer = this.hit.killer
      if (killer && !snakes.has(killer)) snakes.set(killer, capture(killer))
    }
    this.frames.push({
      time, snakes, player, layer: player.layer, viewZoom: player.viewZoom ?? 1,
      obstacleRadius: world.obstacleFields.get(player.layer)?.radius,
    })
    while (this.frames[1]?.time <= time - history) this.frames.shift()
  }

  sample(elapsed) {
    const end = this.frames.at(-1)
    const length = Math.min(history, end.time - this.frames[0].time)
    const duration = length * 2
    // Hold the exact contact pose before moving back through the recording.
    const holding = elapsed < hold
    const reverseTime = elapsed - hold
    const rewinding = !holding && reverseTime < rewind
    const impact = reverseTime - (rewind + duration)
    const u = duration ? clamp((reverseTime - rewind) / duration) : 1
    // Run back to the approach, then ramp from 0.8x to 0.2x at contact.
    const progress = holding ? 1 : rewinding ? 1 - smooth(reverseTime / rewind) : u * (1.6 - 0.6 * u)
    const time = end.time - length * (1 - progress)
    const i = Math.max(0, this.frames.findLastIndex((f) => f.time <= time))
    const a = this.frames[i]
    const b = this.frames[i + 1] || a
    const fraction = a === b ? 0 : clamp((time - a.time) / (b.time - a.time))
    const snakes = []
    let player
    for (const [id, pose] of a.snakes) {
      const s = interpolate(pose, b.snakes.get(id) || pose, fraction)
      s.dead = impact >= 0 && pose.dead
      if (id === end.player) player = s
      else snakes.push(s)
    }
    snakes.push(player)
    player.viewZoom = mix(a.viewZoom, b.viewZoom, fraction)
    return {
      player, snakes, time, impact, holding, rewinding, progress, speed: 0.8 - 0.6 * u,
      hit: this.hit, zoom: smooth(u), obstacleRadius: a.obstacleRadius,
    }
  }
}
