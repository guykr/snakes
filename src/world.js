import { FoodGrid } from './food.js'
export const SIZE = 22800
export const STEP = 1 / 120
export const POWERS = { magnet: 9, double: 10, ghost: 6 }
const SPACE = 6
const RIVALS = 32
const names = [
  'Nova',
  'Ziggy',
  'Flash',
  'Echo',
  'Juno',
  'Pixel',
  'Ivy',
  'Kai',
  'Scout',
  'Pip',
  'Mojo',
  'Luna',
  'Rio',
  'Bolt',
  'Indie',
  'Fizz',
  'Jinx',
  'Dusk',
  'Storm',
  'Ace',
  'Milo',
  'Ruby',
  'Tango',
  'Cosmo',
  'Suki',
  'Kip',
  'Mint',
  'Ash',
  'Otto',
  'Jade',
  'Jet',
  'Remy',
  'Cleo',
  'Sky',
  'Dash',
  'Lux',
]
export const BITE_RATIO = 3
const rand = (a, b) => a + Math.random() * (b - a)
const pick = (array) => array[Math.floor(Math.random() * array.length)]
const colors = [0, 1, 2, 3, 4, 5]
const difference = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
const heading = (a, b) => Math.atan2(b.y - a.y, b.x - a.x)

export function taper(fraction) {
  return Math.min(1, Math.sqrt(fraction * 3.15)) * (0.86 + 0.14 * Math.min(1, fraction * 1.6))
}

export function cameraScale(snake, w, h) {
  const base = Math.min(w, h) < 600 ? Math.min(w, h) / 510 : Math.min(w, h) / 790
  // Keep a useful steering radius even when the whole field fits.
  const far = Math.min(w, h) / (SIZE + 160)
  return Math.max(far, base / (1 + Math.max(0, snake.length - 300) / 640) ** 0.39)
}

export class Snake {
  constructor(x, y, angle, color, score = 0) {
    Object.assign(this, { x, y, angle, target: angle, color, score })
    this.name = 'Rival'
    this.speed = 158
    this.boost = false
    this.dead = false
    this.effects = { magnet: 0, double: 0, ghost: 0 }
    this.growthMultiplier = 1
    this.magnetMultiplier = 0
    this.think = rand(0, 0.14)
    this.path = []
    for (let i = Math.floor(this.length / SPACE); i >= 0; i--) {
      this.path.push({ x: x - i * SPACE * Math.cos(angle), y: y - i * SPACE * Math.sin(angle) })
    }
    this.updateBounds()
  }

  // Skip distant bodies before testing individual trail points. Rebuild
  // bounds only when a sample changes, with room for the moving head.
  updateBounds() {
    let minX = this.x,
      minY = this.y,
      maxX = this.x,
      maxY = this.y
    for (const p of this.path) {
      minX = Math.min(p.x, minX)
      minY = Math.min(p.y, minY)
      maxX = Math.max(p.x, maxX)
      maxY = Math.max(p.y, maxY)
    }
    this.minX = minX - SPACE
    this.minY = minY - SPACE
    this.maxX = maxX + SPACE
    this.maxY = maxY + SPACE
  }

  get length() {
    return 185 + this.score * 5
  }
  get radius() {
    return 15 + 1.65 * (Math.sqrt(this.score + 9) - 3)
  }

  thicknessAt(index) {
    return taper(index / (this.path.length - 1))
  }

  activate(power) {
    // Extra pickups always bank their full time, even at maximum strength.
    this.effects[power] += POWERS[power]
    if (power === 'double') this.growthMultiplier = Math.min(8, this.growthMultiplier * 2)
    if (power === 'magnet') this.magnetMultiplier = Math.min(2.25, this.magnetMultiplier * 1.5 || 1)
  }

  move(dt) {
    for (const k in this.effects) {
      const left = this.effects[k] - dt
      this.effects[k] = left > 1e-9 ? left : 0
    }
    if (!this.effects.double) this.growthMultiplier = 1
    if (!this.effects.magnet) this.magnetMultiplier = 0
    const turn = dt * Math.min(this.boost ? 6.8 : 5.9, this.speed / (this.radius * 1.2))
    this.angle += Math.max(-turn, Math.min(turn, difference(this.target, this.angle)))
    this.speed += ((this.boost ? 324 : 158) - this.speed) * (1 - Math.exp(-16 * dt))
    this.x += this.speed * dt * Math.cos(this.angle)
    this.y += this.speed * dt * Math.sin(this.angle)

    // Sample the actual trail by distance, independent of boost and refresh rate.
    const last = this.path.at(-1)
    const d = Math.sqrt(dist2(this, last))
    if (d >= SPACE) {
      this.path.push({
        x: last.x + ((this.x - last.x) * SPACE) / d,
        y: last.y + ((this.y - last.y) * SPACE) / d,
      })
      if (this.path.length > this.length / SPACE + 1) this.path.shift()
      this.updateBounds()
    }
  }

  canEat(other) {
    return this.length >= other.length * BITE_RATIO && !this.effects.ghost && !other.effects.ghost
  }

  hits(other, point = this, padding = 0) {
    const reach = this.radius + other.radius - 2 + padding
    if (
      point.x < other.minX - reach ||
      point.y < other.minY - reach ||
      point.x > other.maxX + reach ||
      point.y > other.maxY + reach
    )
      return false
    const threshold = reach * reach
    if (dist2(point, other) < threshold) return true
    for (let j = 0; j < other.path.length; j++) {
      const d = dist2(other.path[j], point)
      if (d < threshold && d < (reach - other.radius * (1 - other.thicknessAt(j))) ** 2) return true
    }
    return false
  }
}

export class World {
  constructor(color = 0, populate = true) {
    this.player = new Snake(SIZE / 2, SIZE / 2, -0.22, color)
    this.player.name = 'You'
    this.snakes = [this.player]
    this.food = new FoodGrid()
    this.events = []
    this.respawns = []
    this.time = 0
    this.reason = ''
    this.rivalColors = colors.filter((c) => c !== color)
    if (!populate) return
    for (let i = 0; i < 43200; i++) this.scatter()
    for (let i = 0; i < 864; i++) this.scatter(pick(Object.keys(POWERS)))
    for (let i = 1; i <= 6; i++) {
      this.food.add({ x: SIZE / 2 + i * 40, y: SIZE / 2 - i * 9, color: i % 6, value: 1 })
    }
    this.food.add({ x: SIZE / 2 + 297, y: SIZE / 2 - 66, power: pick(Object.keys(POWERS)) })
    this.snakes.push(
      new Snake(SIZE / 2 - 190, SIZE / 2 - 240, 0.19, this.rivalColors[0], 56),
      new Snake(SIZE / 2 + 300, SIZE / 2 + 210, 3.4, this.rivalColors[2], 20),
    )
    this.snakes[1].name = names[0]
    this.snakes[2].name = names[1]
    for (let i = 2; i < RIVALS; i++) this.spawn()
  }

  get leader() {
    return this.snakes.reduce((best, s) => (!best || s.length > best.length ? s : best), null)
  }

  scatter(power, origin) {
    const position = (axis) =>
      origin
        ? rand(Math.max(38, origin[axis] - 940), Math.min(SIZE - 38, origin[axis] + 940))
        : rand(38, SIZE - 38)
    this.food.add({
      x: position('x'),
      y: position('y'),
      color: pick(colors),
      value: 1,
      power,
    })
  }

  spawn() {
    // Maintain encounters as the player crosses the large arena.
    const around = (axis) =>
      rand(Math.max(445, this.player[axis] - 2180), Math.min(SIZE - 445, this.player[axis] + 2180))
    for (let i = 0; i < 32; i++) {
      const s = new Snake(
        around('x'),
        around('y'),
        rand(0, 6.28),
        pick(this.rivalColors),
        Math.floor(rand(0, 50)),
      )
      if (dist2(this.player, s) < 750 ** 2 || s.path.some((p) => dist2(this.player, p) < 600 ** 2))
        continue
      if (this.snakes.some((o) => s.hits(o, s, 110) || o.hits(s, o, 100))) continue
      s.name = names.find((name) => !this.snakes.some((o) => o.name === name))
      this.snakes.push(s)
      return
    }
    this.respawns.push(this.time + 1)
  }

  steer(s) {
    // Prefer reachable meals in front. Probe a fan of escape routes near hazards.
    let target = s.angle,
      best = 370 ** 2
    for (const f of this.food.near(s, 400)) {
      const d = dist2(f, s)
      if (d > 400 ** 2) continue
      const a = heading(s, f)
      const cost = (d + 5000 * difference(a, s.angle) ** 2) / (f.power ? 2 : f.value)
      if (cost < best) {
        best = cost
        target = a
      }
    }
    for (const other of this.snakes) {
      const d = dist2(s, other)
      if (d < 245 ** 2 && s.canEat(other) && d * 0.11 < best) {
        best = d * 0.11
        target = heading(s, other)
      }
    }
    let safest = -Infinity
    for (const delta of [0, 0.55, -0.55, 1.1, -1.1, 1.7, -1.7, 2.4, -2.4, Math.PI]) {
      const a = s.angle + delta
      const probe = { x: s.x + Math.cos(a) * 86, y: s.y + Math.sin(a) * 86 }
      let score = -Math.abs(difference(a, target)) - 0.24 * Math.abs(delta)
      const edge = Math.min(probe.x, probe.y, SIZE - probe.x, SIZE - probe.y)
      if (edge < 55) score -= 4 + (55 - edge) * 0.1
      if (!s.effects.ghost && this.snakes.some((o) => s !== o && s.hits(o, probe, 22) && !s.canEat(o)))
        score -= 8
      if (score > safest) {
        safest = score
        s.target = a
      }
    }
    if (Math.abs(difference(s.target, target)) < 0.29) s.target = target
    s.boost = safest > -0.4 && (s.boost ? Math.random() < 0.76 : Math.random() < 0.027)
  }

  eat(s) {
    const magnet = s.magnetMultiplier
    const reach = s.radius + 6
    const range = Math.max(185 * magnet, reach + 11)
    let nutrition = 0
    for (const f of this.food.near(s, range)) {
      const d = dist2(s, f)
      if (d > (reach + (f.power ? 11 : 0)) ** 2) {
        if (magnet && !f.power && d < (185 * magnet) ** 2) {
          const t = Math.min(0.4, (STEP * 450 * magnet) / Math.sqrt(d))
          this.food.pull(f, s, t)
        }
        continue
      }
      if (f.power) s.activate(f.power)
      else nutrition += f.value
      if (s === this.player) this.events.push({ type: 'eat', food: f })
      this.food.remove(f)
      if (!f.expires) this.scatter(f.power, f)
    }
    // Apply all pickups collected together before scoring this step's food.
    s.score += nutrition * s.growthMultiplier
  }

  kill(s, reason, hunter) {
    s.dead = true
    if (s === this.player) this.reason = reason
    else this.respawns.push(this.time + rand(2, 4))
    // A bite awards one third of the trail's usual food directly.
    const gain = hunter ? Math.ceil(s.path.length / 3) * hunter.growthMultiplier : 0
    if (hunter) hunter.score += gain
    for (let i = 0; i < s.path.length; i += 3) {
      this.food.add({ ...s.path[i], value: hunter ? 2 : 3, color: s.color, expires: this.time + 36 })
    }
    this.events.push({ type: 'death', snake: s, hunter, gain })
  }

  step() {
    if (this.player.dead) return
    this.time += STEP
    for (const s of this.snakes) {
      if (s !== this.player && (s.think -= STEP) <= 0) {
        this.steer(s)
        s.think = rand(0.095, 0.16)
      }
      s.move(STEP)
    }
    // Decide collisions at pre-meal sizes. The largest successful hunter
    // gets the bite when multiple heads reach the same prey in one step.
    const crashes = new Map(),
      bites = new Map()
    for (const s of this.snakes) {
      if (Math.min(s.x, s.y, SIZE - s.x, SIZE - s.y) <= s.radius) {
        crashes.set(s, 'You hit the border')
        continue
      }
      if (s.effects.ghost) continue
      for (const other of this.snakes) {
        if (s === other || other.effects.ghost || !s.hits(other)) continue
        if (s.canEat(other)) {
          if (!bites.has(other) || s.length > bites.get(other).length) bites.set(other, s)
        } else crashes.set(s, 'You ran into a rival')
      }
    }
    for (const [prey, hunter] of bites) {
      if (!crashes.has(hunter) && !bites.has(hunter) && crashes.get(prey) !== 'You hit the border') {
        this.kill(prey, hunter.name + ' ate you', hunter)
      }
    }
    for (const [snake, reason] of crashes) if (!snake.dead) this.kill(snake, reason)
    for (let i = this.snakes.length - 1; i >= 0; i--) {
      const s = this.snakes[i]
      if (s.dead) this.snakes.splice(i, 1)
      else this.eat(s)
    }
    for (let i = this.respawns.length - 1; i >= 0; i--) {
      if (this.respawns[i] <= this.time) {
        this.respawns.splice(i, 1)
        this.spawn()
      }
    }
    if (Math.floor(this.time) !== Math.floor(this.time - STEP)) {
      this.food.expire(this.time)
      for (let i = this.snakes.length - 1; i >= 0; i--) {
        const s = this.snakes[i]
        const cutoff = Math.max(3150, this.viewRadius || 0) ** 2
        if (
          s !== this.player &&
          dist2(this.player, s) > cutoff &&
          s.path.every((pt) => dist2(this.player, pt) > cutoff)
        ) {
          this.snakes.splice(i, 1)
          this.respawns.push(this.time)
        }
      }
    }
  }
}
