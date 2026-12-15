import { FoodGrid, TILE } from './food.js'
import { ObstacleField } from './obstacles.js'
export const SIZE = 22800
const CENTER = SIZE / 2
// Keep a shared origin so dives line up with the silhouettes below.
// Entry scores quadruple per dive, so the growth in head width doubles.
const arenas = []
export function arenaFor(layer) {
  if (!arenas[layer]) {
    const size = SIZE + (SIZE / 5) * (2 ** Math.max(0, layer - 2) - 1)
    arenas[layer] = { size, min: CENTER - size / 2, max: CENTER + size / 2 }
  }
  return arenas[layer]
}

function edgeDistance({ min, max }, x, y) {
  return Math.min(x - min, y - min, max - x, max - y)
}

export const STEP = 1 / 120
export const BONUS_SCORE = 100
export const REVIVE_SECONDS = 3
export const POWERS = { magnet: 9, double: 10, ghost: 6 }
export const SPACE = 6
export const DROP_LIFETIME = 36
const START_RADIUS = 15
const START_REACH = 21
const SCATTER_RANGE = 940
export const LAYER_GRACE = 1.2
// Rivals can't bite a new run's player until the opening settles.
export const OPENING_GRACE = 10
const LANDING_DELAY = 0.4 // Match the head reaching full depth in diveFrame.
const WAVE_SECONDS = 0.52
const PUSH_SECONDS = 0.3
export const FLOAT_SECONDS = 5
const FIRST_DIVE = 150
export const layerStart = (layer) => (layer === 1 ? 0 : FIRST_DIVE * 4 ** (layer - 2))
const layerForScore = (score) =>
  score < FIRST_DIVE ? 1 : 2 + Math.floor(Math.log2(score / FIRST_DIVE) / 2)
const RIVALS = 18
const FOOD_POINTS = 43200
const POWER_COUNT = 360
// As the camera pulls back, group the same field's points into fewer pickups.
// Cap the value as the camera approaches its zoom limit.
const pelletValue = (layer) => 2 ** Math.min(6, Math.max(1, layer - 1))
// Keep the same depth range that spawn() populates. Otherwise a single
// background rival can keep opening larger fields indefinitely.
const DEPTH_COUNTS = [3, 1]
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

// Where a head met another body, recorded on deaths for the recap.
function touch(head, body) {
  let best = body
  for (const point of body.path) if (dist2(point, head) < dist2(best, head)) best = point
  return { x: (head.x + best.x) / 2, y: (head.y + best.y) / 2 }
}

// Populate deeper fields only as snakes or the camera reach each tile.
function fillTile(grid, x, y, value, { min, max }) {
  const x0 = Math.max(x, min + 38),
    x1 = Math.min(x + TILE, max - 38)
  const y0 = Math.max(y, min + 38),
    y1 = Math.min(y + TILE, max - 38)
  if (x0 >= x1 || y0 >= y1) return
  // Preserve points per unit of area as the field expands.
  const fraction = ((x1 - x0) * (y1 - y0)) / (SIZE - 76) ** 2
  const add = (power) =>
    grid.add({ x: rand(x0, x1), y: rand(y0, y1), color: pick(colors), value, power })
  const count = Math.floor((FOOD_POINTS / value) * fraction + Math.random())
  for (let i = 0; i < count; i++) add()
  if (Math.random() < POWER_COUNT * fraction) add(pick(Object.keys(POWERS)))
}

export function taper(fraction) {
  return Math.min(1, Math.sqrt(fraction * 3.15)) * (0.86 + 0.14 * Math.min(1, fraction * 1.6))
}

// Share the same zoom curve with movement, independent of screen size.
function zoomFactor(length) {
  return Math.min((SIZE + 160) / 790, (1 + Math.max(0, length - 300) / 640) ** 0.39)
}

function cameraZoom(snake) {
  return snake.viewZoom ?? 1 / zoomFactor(snake.length)
}

// Half the diagonal of a 16:9 desktop view at the starting zoom, in arena
// units. Spawning and recycling use this fixed view so the rules don't
// depend on the window size.
export const VIEW_RADIUS = 810

export function cameraScale(snake, w, h) {
  const side = Math.min(w, h)
  const base = side / (side < 600 ? 510 : 790)
  return base * cameraZoom(snake)
}

export class Snake {
  constructor(x, y, angle, color, score = 0, initialTrail = Infinity) {
    this.bonusProgress = 0
    this.floatLeft = 0
    this.recoil = 0
    Object.assign(this, { x, y, angle, target: angle, color, score })
    this.name = 'Rival'
    this.layerGrace = 0
    this.biteGrace = 0
    this.descending = false
    this.push = null
    this.pace = this.targetPace
    this.speed = 158 * this.pace
    this.dashUntil = 0
    this.nextDash = 0
    this.boost = false
    this.dead = false
    this.drained = new Set()
    this.effects = { magnet: 0, double: 0, ghost: 0 }
    this.growthMultiplier = 1
    this.magnetMultiplier = 0
    this.think = rand(0, 0.14)
    this.path = []
    for (let i = Math.floor(Math.min(initialTrail, this.length) / SPACE); i >= 0; i--) {
      this.path.push({ x: x - i * SPACE * Math.cos(angle), y: y - i * SPACE * Math.sin(angle) })
    }
    this.updateBounds()
  }

  // Conservative bounds reject distant probes. Grow with the head on each
  // move, and tighten periodically as old samples leave the tail.
  updateBounds() {
    this.trimmed = 0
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

  get score() {
    return this.points
  }

  set score(value) {
    // Credit gains at pickup time so releasing boost never banks skipped points.
    const gain = value - (this.points ?? 0)
    if (!this.boost && gain > 0) {
      this.bonusProgress = Math.min(BONUS_SCORE, this.bonusProgress + gain)
    }
    if (!this.floatLeft && value !== this.points) this.layer = layerForScore(value)
    this.points = value
    this.peak = Math.max(this.peak ?? 0, value)
  }

  changeScore(delta) {
    if (!delta) return
    const previous = this.layer
    this.score += delta
    this.arrive(previous)
  }

  arrive(previous) {
    if (this.layer === previous) return
    const { min, max, size } = arenaFor(this.layer)
    if (size < arenaFor(previous).size) {
      // A lift or drain beyond the smaller walls needs room to turn at boost.
      const margin = this.radius + 324 * this.pace * LAYER_GRACE
      const inside = (n) => Math.max(min + margin, Math.min(max - margin, n))
      const dx = inside(this.x) - this.x, dy = inside(this.y) - this.y
      if (dx || dy) this.translate(dx, dy)
    }
    this.layerGrace = LAYER_GRACE
    this.descending = this.layer > previous
    this.push = null
  }

  drift(obstacles) {
    const push = this.push
    push.age += STEP
    if (push.age <= 0) return
    const remaining = Math.max(0, 1 - push.age / PUSH_SECONDS)
    const fraction = push.remaining - remaining * remaining
    push.remaining = remaining * remaining
    if (!remaining) this.push = null
    const dx = push.dx * fraction, dy = push.dy * fraction
    const x = this.x + dx, y = this.y + dy
    // A wave can't force a head through a wall or into a spike.
    if (
      edgeDistance(arenaFor(this.layer), x, y) <= this.radius + SPACE ||
      obstacles?.contact({ x, y }, this.radius)
    ) {
      this.push = null
      return
    }
    this.translate(dx, dy)
  }

  // Move the entire trail together to preserve sample spacing and hit tests.
  translate(dx, dy) {
    this.x += dx
    this.y += dy
    this.minX += dx
    this.maxX += dx
    this.minY += dy
    this.maxY += dy
    for (const p of this.path) {
      p.x += dx
      p.y += dy
    }
  }

  canContact(other) {
    return this.layer === other.layer && !this.layerGrace && !other.layerGrace
  }

  get length() {
    return 185 + this.score * 5
  }
  get targetPace() {
    // Keep the starting speed, then add up to 12% as the snake matures.
    return zoomFactor(this.length) * (1 + (0.12 * this.score) / (this.score + 350))
  }

  get radius() {
    return START_RADIUS + 1.65 * (Math.sqrt(this.score + 9) - 3)
  }

  get pickupRadius() {
    return this.radius * (START_REACH / START_RADIUS)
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

  move(dt, playerControlled = false) {
    this.layerGrace = Math.max(0, this.layerGrace - dt)
    this.biteGrace = Math.max(0, this.biteGrace - dt)
    if (this.floatLeft > 0) {
      this.floatLeft -= dt
      if (this.floatLeft < 1e-9) {
        this.floatLeft = 0
        const previous = this.layer
        this.layer = layerForScore(this.score)
        this.arrive(previous)
      }
    }
    for (const k in this.effects) {
      const left = this.effects[k] - dt
      this.effects[k] = left > 1e-9 ? left : 0
    }
    if (!this.effects.ghost && this.drained.size) this.drained.clear()
    if (!this.effects.double) this.growthMultiplier = 1
    if (!this.effects.magnet) this.magnetMultiplier = 0
    this.pace += (this.targetPace - this.pace) * (1 - Math.exp(-3 * dt))
    // Keep the player's steering response consistent as the head grows.
    const playerRate = this.boost ? 9.2 : 7.6
    const turnRate = playerControlled
      ? playerRate
      : Math.min(this.boost ? 6.8 : 5.9, this.speed / (this.radius * 1.2))
    const turn = dt * turnRate
    if (this.recoil > 0) this.recoil -= dt
    else this.angle += Math.max(-turn, Math.min(turn, difference(this.target, this.angle)))
    this.speed += ((this.boost ? 324 : 158) * this.pace - this.speed) * (1 - Math.exp(-16 * dt))
    this.x += this.speed * dt * Math.cos(this.angle)
    this.y += this.speed * dt * Math.sin(this.angle)

    // Sample the actual trail by distance, independent of boost and refresh rate.
    const last = this.path.at(-1)
    const d = Math.sqrt(dist2(this, last))
    if (d < SPACE) return
    // A boosted giant can travel several sample intervals in a single tick.
    const dx = (this.x - last.x) / d,
      dy = (this.y - last.y) / d
    for (let distance = SPACE; distance <= d; distance += SPACE) {
      this.path.push({ x: last.x + dx * distance, y: last.y + dy * distance })
    }
    const extra = this.path.length - Math.floor(this.length / SPACE) - 1
    if (extra > 0) {
      this.path.splice(0, extra)
      this.trimmed += extra
    }
    if (this.trimmed >= 128) {
      this.updateBounds()
    } else {
      const newest = this.path.at(-1)
      this.minX = Math.min(this.minX, newest.x - SPACE)
      this.minY = Math.min(this.minY, newest.y - SPACE)
      this.maxX = Math.max(this.maxX, newest.x + SPACE)
      this.maxY = Math.max(this.maxY, newest.y + SPACE)
    }
  }

  canDrain(other) {
    return (
      this.effects.ghost > 0 &&
      this.canContact(other) &&
      !this.dead &&
      this !== other &&
      !other.dead &&
      !other.effects.ghost &&
      other.score > 0 &&
      !this.drained.has(other)
    )
  }

  canEat(other) {
    return (
      this.canContact(other) &&
      this.length >= other.length * BITE_RATIO &&
      !other.biteGrace &&
      !this.effects.ghost &&
      !other.effects.ghost
    )
  }

  hits(other, point = this, padding = 0) {
    if (!this.canContact(other)) return false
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
    for (let j = 0; j < other.path.length; ) {
      const d = dist2(other.path[j], point)
      if (d < threshold) {
        if (d < (reach - other.radius * (1 - other.thicknessAt(j))) ** 2) return true
        j++
      } else {
        // Trail samples are at most SPACE apart. No nearer point can reach
        // the probe until the trail has covered the gap to its outer radius.
        j += Math.max(1, Math.floor((Math.sqrt(d) - reach) / SPACE))
      }
    }
    return false
  }
}

export class World {
  constructor(color = 0, populate = true) {
    this.player = new Snake(SIZE / 2, SIZE / 2, -0.22, color)
    this.player.name = 'You'
    this.snakes = [this.player]
    this.populated = populate
    this.fields = new Map([[1, new FoodGrid()]])
    this.obstacleFields = new Map()
    this.events = []
    this.waves = []
    this.respawns = []
    this.time = 0
    this.tick = 0
    this.reason = ''
    this.continueUsed = false
    this.rivalColors = colors.filter((c) => c !== color)
    if (!populate) return
    for (let i = 0; i < FOOD_POINTS / pelletValue(1); i++) this.scatter()
    for (let i = 0; i < POWER_COUNT; i++) this.scatter({ power: pick(Object.keys(POWERS)) })
    for (let i = 1; i <= 6; i++) {
      this.food.add({ x: SIZE / 2 + i * 40, y: SIZE / 2 - i * 9, color: i % 6, value: 1 })
    }
    this.food.add({ x: SIZE / 2 + 297, y: SIZE / 2 - 66, power: pick(Object.keys(POWERS)) })
    this.snakes.push(
      new Snake(SIZE / 2 - 190, SIZE / 2 - 240, 0.19, this.rivalColors[0], 56),
      new Snake(SIZE / 2 + 300, SIZE / 2 + 210, 3.4, this.rivalColors[2], 20),
    )
    this.snakes[1].name = names[0]
    // Nova stays big for drama but can't bite until the opening settles.
    this.player.biteGrace = OPENING_GRACE
    this.snakes[2].name = names[1]
    // A first glimpse below the starting lane.
    const deep = new Snake(SIZE / 2 + 85, SIZE / 2 - 130, 0.98, this.rivalColors[1], 205)
    deep.name = names[2]
    this.snakes.push(deep)
    for (let i = 3; i < RIVALS; i++) this.spawn()
  }

  get viewRadius() {
    return VIEW_RADIUS / cameraZoom(this.player) + 200
  }

  get spawnRadius() {
    // Spread giant rivals farther out as the arena opens up.
    const spacing = 1 + 0.1 * Math.min(4, Math.max(0, this.player.layer - 3))
    return this.viewRadius * spacing
  }

  foodAt(layer) {
    if (!this.fields.has(layer)) {
      const value = pelletValue(layer)
      const arena = arenaFor(layer)
      const populate = (grid, x, y) => fillTile(grid, x, y, value, arena)
      this.fields.set(layer, new FoodGrid([], this.populated ? populate : null))
    }
    return this.fields.get(layer)
  }

  obstaclesAt(layer) {
    if (layer < 2 || !this.populated) return null
    if (!this.obstacleFields.has(layer)) {
      const scale = zoomFactor(185 + layerStart(layer) * 5)
      this.obstacleFields.set(layer, new ObstacleField(layer, arenaFor(layer), scale))
    }
    const field = this.obstacleFields.get(layer)
    if (layer === this.player.layer) field.setZoom(cameraZoom(this.player))
    return field
  }

  repel(s, obstacle) {
    const outward = heading(obstacle, s)
    const incoming = difference(s.angle, outward + Math.PI)
    if (Math.cos(incoming) <= 0 || s.recoil > 0) return
    if (s === this.player && s.boost && !s.floatLeft) {
      s.floatLeft = FLOAT_SECONDS
      const previous = s.layer
      s.layer--
      s.arrive(previous)
      this.events.push({ type: 'lift', obstacle })
      return
    }
    // Reflect a glancing hit and bias it slightly away from the rim.
    s.angle = s.target = outward - incoming * 0.8
    s.recoil = 0.15
    s.speed += 100 * s.pace
    if (s === this.player) this.events.push({ type: 'bounce', obstacle })
  }

  get food() {
    return this.foodAt(this.player.layer)
  }

  set food(grid) {
    this.fields.set(this.player.layer, grid)
  }

  get hasContinue() {
    return !this.continueUsed && this.player.bonusProgress >= BONUS_SCORE
  }

  revive() {
    const old = this.player
    if (!old.dead || !this.hasContinue) return false

    // Pick a clear spot near the action, with the head facing into the field.
    // The curved starting trail fits even if the old snake was longer than the map.
    const { min, max, size } = arenaFor(layerForScore(old.score))
    const bend = Math.min(size / 10, Math.max(480, old.radius * 8))
    const margin = 2 * bend + old.radius
    const inside = (n) => Math.max(min + margin, Math.min(max - margin, n))
    const towardCenter = Math.atan2(CENTER - old.y, CENTER - old.x)
    let next
    for (let i = 0; i < 12; i++) {
      const angle = towardCenter + (i * Math.PI) / 6
      const x = inside(old.x + Math.cos(angle) * bend * 1.8)
      const y = inside(old.y + Math.sin(angle) * bend * 1.8)
      next = new Snake(x, y, Math.atan2(CENTER - y, CENTER - x), old.color, old.score, 0)
      if (this.obstaclesAt(next.layer)?.contact(next, next.radius * 2)) continue
      if (!this.snakes.some((s) => next.hits(s, next, 150))) break
    }
    next.name = old.name
    next.style = old.style
    next.peak = old.peak
    next.effects.ghost = REVIVE_SECONDS
    const a = next.angle
    next.path = old.path.map((_, i) => {
      const t = ((old.path.length - 1 - i) * SPACE) / bend
      return {
        x: next.x + bend * (Math.sin(a - t) - Math.sin(a)),
        y: next.y + bend * (Math.cos(a) - Math.cos(a - t)),
      }
    })
    next.updateBounds()
    // Reclaim only this life’s uneaten drops, so the player cannot farm their own death.
    for (const f of this.food.drops) if (f.playerDrop) this.food.remove(f)
    this.continueUsed = true
    this.reason = ''
    this.player = next
    this.snakes.unshift(next)
    return true
  }

  get leader() {
    let best = null
    for (const s of this.snakes) {
      if (s.layer === this.player.layer && (!best || s.length > best.length)) best = s
    }
    return best
  }

  scatter({ power, value = pelletValue(1) } = {}, origin, layer = this.player.layer) {
    const { min, max } = arenaFor(layer)
    const position = (axis) =>
      origin
        ? rand(Math.max(min + 38, origin[axis] - SCATTER_RANGE), Math.min(max - 38, origin[axis] + SCATTER_RANGE))
        : rand(min + 38, max - 38)
    this.foodAt(layer).add({
      x: position('x'),
      y: position('y'),
      color: pick(colors),
      value,
      power,
    })
  }

  spawn() {
    const p = this.player
    // Keep most rivals playable and a few visible in the depths.
    const count = (layer) => this.snakes.filter((s) => s.layer === layer).length
    const depth = DEPTH_COUNTS.findIndex((target, i) => count(p.layer + i + 1) < target) + 1
    const layer = p.layer + depth
    const low = layerStart(layer)
    const challenger =
      !p.floatLeft && layer === p.layer && p.score >= 90 && this.time > 4 && Math.random() < 0.42
    const score = Math.floor(
      challenger
        ? rand(Math.max(low, 0.56 * p.score), Math.max(low + 1, p.score * 0.95))
        : rand(low, low ? 1.75 * low : 50),
    )
    const margin = 445 + 1.65 * Math.sqrt(score)
    const { min, max, size } = arenaFor(layer)
    const minDistance = Math.min(this.spawnRadius, size / 2 - margin)
    const range = Math.max(2180, minDistance * 1.32)
    const around = (axis) =>
      rand(Math.max(min + margin, p[axis] - range), Math.min(max - margin, p[axis] + range))
    for (let i = 0; i < 32; i++) {
      const x = around('x'),
        y = around('y')
      const angle = challenger ? Math.atan2(p.y - y, p.x - x) + rand(-0.4, 0.4) : rand(0, 6.28)
      const s = new Snake(x, y, angle, pick(this.rivalColors), score, 425)
      if (this.obstaclesAt(layer)?.contact(s, s.radius * 2)) continue
      if (
        dist2(p, s) < minDistance ** 2 ||
        s.path.some((pt) => dist2(p, pt) < Math.max(600, minDistance - 150) ** 2)
      )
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
    for (const f of this.foodAt(s.layer).near(s, 400)) {
      const d = dist2(f, s)
      if (d > 400 ** 2) continue
      const a = heading(s, f)
      const priority = f.power ? 2 : f.expires ? f.value : 1
      const cost = (d + 5000 * difference(a, s.angle) ** 2) / priority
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
    // Give the player a short opening, then predict their path. A rival
    // too small to block safely flees instead of becoming an easy meal.
    const p = this.player
    const distance = Math.sqrt(dist2(s, p))
    const pressure = Math.min(1, this.time / 75 + p.score / 500)
    let maneuver = false
    if (
      this.time >= 3 &&
      s.canContact(p) &&
      !p.effects.ghost &&
      !s.effects.ghost &&
      distance < (400 + pressure * 310) * Math.max(s.pace, p.pace)
    ) {
      const bearing = heading(s, p)
      const ahead = Math.cos(bearing + Math.PI - p.angle)
      if (p.canEat(s)) {
        if (ahead > 0 && distance < Math.max(210, p.speed * 0.82)) {
          target = bearing + Math.PI
          maneuver = true
        }
      } else if (s.canEat(p) || ahead > -0.25) {
        // Predators aim for contact. Peers try to cross the player's route.
        const lead = s.canEat(p) ? Math.min(0.55, distance / (2 * s.speed)) : 0.85 - 0.25 * pressure
        target = heading(s, {
          x: p.x + Math.cos(p.angle) * p.speed * lead,
          y: p.y + Math.sin(p.angle) * p.speed * lead,
        })
        maneuver = true
      }
    }
    if (this.time >= 3 && s.canDrain(p) && distance < 320 * s.pace) {
      target = heading(s, p)
      maneuver = true
    }
    let safest = -Infinity
    const obstacles = this.obstaclesAt(s.layer)
    const look = Math.max(86, s.speed * 0.38, s.radius * 2.5)
    for (const delta of [0, 0.55, -0.55, 1.1, -1.1, 1.7, -1.7, 2.4, -2.4, Math.PI]) {
      const a = s.angle + delta
      const probe = { x: s.x + Math.cos(a) * look, y: s.y + Math.sin(a) * look }
      let score = -Math.abs(difference(a, target)) - 0.24 * Math.abs(delta)
      const edge = edgeDistance(arenaFor(s.layer), probe.x, probe.y)
      const obstacle = obstacles?.contact(probe, s.radius * 1.45)
      if (obstacle) score -= obstacle.type === 'spikes' ? 12 : 3
      if (edge < s.radius + 32) score -= 4 + (s.radius + 32 - edge) * 0.1
      if (!s.effects.ghost && this.snakes.some((o) => s !== o && s.hits(o, probe, 22) && !s.canEat(o)))
        score -= 8
      if (score > safest) {
        safest = score
        s.target = a
      }
    }
    if (Math.abs(difference(s.target, target)) < 0.29) s.target = target
    const aligned = safest > -0.5 && Math.abs(difference(s.target, s.angle)) < 0.64
    if (aligned && this.time >= s.nextDash && (maneuver || Math.random() < 0.035)) {
      s.dashUntil = this.time + rand(0.32, 0.58)
      s.nextDash = this.time + rand(1.7, 2.45) - pressure * 0.62
    }
    s.boost = aligned && this.time < s.dashUntil
  }

  eat(s, elapsed = STEP) {
    const grid = this.foodAt(s.layer)
    const magnet = s.magnetMultiplier
    const reach = s.pickupRadius
    const powerReach = reach + 11
    // Preserve Magnet's pull distance beyond the edge of a growing head.
    const magnetReach = magnet ? reach + (185 * magnet - START_REACH) : 0
    const range = Math.max(magnetReach, powerReach, s.radius + grid.maxDropSize)
    let nutrition = 0
    for (const f of grid.near(s, range)) {
      const d = dist2(s, f)
      const pickup = f.power ? powerReach : f.size ? Math.max(reach, s.radius + f.size) : reach
      if (d > pickup ** 2) {
        if (!f.power && d < magnetReach ** 2) {
          const t = Math.min(0.4, (elapsed * 450 * magnet) / Math.sqrt(d))
          grid.pull(f, s, t)
        }
        continue
      }
      if (f.power) s.activate(f.power)
      else nutrition += f.value
      if (s === this.player) this.events.push({ type: 'eat', food: f })
      grid.remove(f)
      // Once a mouth is comparable to the scatter area, local replacements
      // can be swallowed again every tick. Replenish across the field instead.
      if (!f.expires) this.scatter(f, reach > SCATTER_RANGE / 2 ? null : f, s.layer)
    }
    // Apply all pickups collected together before scoring this step's food.
    s.changeScore(nutrition * s.growthMultiplier)
  }

  drain(hunter) {
    for (const target of this.snakes) {
      if (!hunter.canDrain(target) || !hunter.hits(target)) continue
      hunter.drained.add(target)
      const stolen = Math.min(50, Math.ceil(target.score / 5))
      const gain = stolen * hunter.growthMultiplier
      const layer = hunter.layer
      target.changeScore(-stolen)
      hunter.changeScore(gain)
      // Trim the tail immediately, even on ticks without a new trail sample.
      const extra = target.path.length - Math.floor(target.length / SPACE) - 1
      if (extra > 0) {
        target.path.splice(0, extra)
        target.updateBounds()
      }
      this.events.push({
        type: 'drain',
        layer,
        hunter,
        snake: target,
        gain,
        stolen,
        x: hunter.x,
        y: hunter.y,
      })
    }
  }

  kill(s, reason, hunter, cause) {
    s.dead = true
    if (s === this.player) this.reason = reason
    else this.respawns.push(this.time + rand(2, 4))
    // A bite awards one third of the trail's usual food directly.
    const gain = hunter ? Math.ceil(s.path.length / 3) * hunter.growthMultiplier : 0
    if (hunter) hunter.changeScore(gain)
    this.dropFood(s, hunter ? 2 : 3)
    this.events.push({ type: 'death', snake: s, hunter, gain, cause })
  }

  dropFood(s, value) {
    // Space the balls by diameter along the actual trail. Pack the same
    // total nutrition into fewer, larger bites as the body thickens.
    const grid = this.foodAt(s.layer)
    const { min, max } = arenaFor(s.layer)
    const last = s.path.length - 1
    const budget = Math.ceil(s.path.length / 3)
    const radius = s.radius
    const base = Math.max(8.5, radius * 0.35)
    const count = Math.min(budget, 1 + Math.round((last * SPACE) / (base * 1.55)))
    const total = budget * value
    for (let i = 0; i < count; i++) {
      const fraction = count === 1 ? 1 : i / (count - 1)
      const index = Math.round(fraction * last)
      const point = s.path[index]
      // Fan out across the local width while preserving even coverage
      // along the body. Narrow the scatter at the tip of the tail.
      const before = s.path[Math.max(0, index - 1)]
      const after = s.path[Math.min(last, index + 1)]
      const dx = after.x - before.x,
        dy = after.y - before.y
      const spread = Math.min(radius * 0.67, radius - START_RADIUS) * taper(fraction)
      const phase = i * 2.399963 + s.angle
      const offset = (spread * Math.sin(phase)) / (Math.hypot(dx, dy) || 1)
      const size = base + Math.min(base * 0.14, base - 8.5) * Math.sin(i * 4.1)
      const inside = (n) => Math.max(min + size, Math.min(max - size, n))
      grid.add({
        x: inside(point.x - dy * offset),
        y: inside(point.y + dx * offset),
        size,
        fromHead: 1 - fraction,
        value: Math.round(((i + 1) * total) / count) - Math.round((i * total) / count),
        color: s.color,
        playerDrop: s === this.player,
        expires: this.time + DROP_LIFETIME,
      })
    }
  }

  land(source) {
    source.descending = false
    const { x, y, layer, radius } = source
    const range = radius * 10
    const stride = Math.max(1, Math.floor(radius * 0.4 / SPACE))
    this.waves.push({ x, y, layer, range, progress: 0 })
    for (const s of this.snakes) {
      if (s === source || s.dead || s.layer !== layer) continue
      if (s.descending && s.layerGrace > LAYER_GRACE - LANDING_DELAY) continue
      if (s.maxX < x - range || s.minX > x + range || s.maxY < y - range || s.minY > y + range)
        continue

      // Probe a crossing body once at impact, even if its head is far away.
      let nearest = s
      let best = dist2(s, source)
      let sample = -1
      for (let j = s.path.length - 1; j >= 0; j -= stride) {
        const d = dist2(s.path[j], source)
        if (d < best) {
          best = d
          nearest = s.path[j]
          sample = j
        }
      }
      if (best >= range * range) continue
      const distance = Math.sqrt(best)
      // For an exact overlap, slide sideways instead of along the trail.
      const angle = distance < radius * 0.25
        ? (sample > 0 ? heading(s.path[sample - 1], nearest) : s.angle) + Math.PI / 2
        : heading(source, nearest)
      const strength = radius * 5 * (1 - distance / range)
      s.push = {
        dx: Math.cos(angle) * strength,
        dy: Math.sin(angle) * strength,
        // Invert the rendered wave's ease-out so the push starts at the rim.
        age: -WAVE_SECONDS * (1 - Math.sqrt(1 - distance / range)),
        remaining: 1,
      }
    }
  }

  step() {
    if (this.player.dead) return
    const zoom = cameraZoom(this.player)
    this.time += STEP
    this.tick++
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wave = this.waves[i]
      wave.progress += STEP / WAVE_SECONDS
      if (wave.progress >= 1) this.waves.splice(i, 1)
    }
    for (const s of this.snakes) {
      if (s !== this.player && (s.think -= STEP) <= 0) {
        this.steer(s)
        s.think = rand(0.08, 0.14) / Math.min(2, s.pace)
      }
      s.move(STEP, s === this.player)
      if (s.push) s.drift(this.obstaclesAt(s.layer))
      if (!s.layerGrace) {
        const obstacle = this.obstaclesAt(s.layer)?.contact(s, s.radius)
        if (obstacle?.type === 'repeller') this.repel(s, obstacle)
        else if (obstacle) {
          // Keep the spike as it was hit, before this step's zoom update.
          const d = Math.sqrt(dist2(obstacle, s)) || 1
          this.kill(s, 'You hit the spikes', null, {
            obstacle: { x: obstacle.x, y: obstacle.y, radius: obstacle.radius },
            x: s.x + ((obstacle.x - s.x) * s.radius) / d,
            y: s.y + ((obstacle.y - s.y) * s.radius) / d,
          })
        }
      }
    }
    // Decide collisions at pre-meal sizes. The largest successful hunter
    // gets the bite when multiple heads reach the same prey in one step.
    const crashes = new Map(),
      bites = new Map(),
      blockers = new Map()
    for (const s of this.snakes) {
      if (s.dead) continue
      if (edgeDistance(arenaFor(s.layer), s.x, s.y) <= s.radius) {
        crashes.set(s, 'You hit the border')
        continue
      }
      if (s.effects.ghost) continue
      for (const other of this.snakes) {
        if (s === other || other.dead || other.effects.ghost || !s.hits(other)) continue
        if (s.canEat(other)) {
          if (!bites.has(other) || s.length > bites.get(other).length) bites.set(other, s)
        } else if (!blockers.has(s)) {
          crashes.set(s, 'You ran into a rival')
          blockers.set(s, other)
        }
      }
    }
    for (const [prey, hunter] of bites) {
      if (!crashes.has(hunter) && !bites.has(hunter) && crashes.get(prey) !== 'You hit the border') {
        this.kill(prey, hunter.name + ' ate you', hunter, { by: hunter, ...touch(hunter, prey) })
      }
    }
    for (const [snake, reason] of crashes) {
      const by = blockers.get(snake)
      if (!snake.dead) this.kill(snake, reason, null, by && { by, ...touch(snake, by) })
    }
    // Drain only survivors, after normal collisions have resolved at pre-hit sizes.
    for (const hunter of this.snakes) {
      if (!hunter.dead && hunter.effects.ghost && hunter.boost) this.drain(hunter)
    }
    const deepest = DEPTH_COUNTS.length + (this.player.floatLeft ? 1 : 0)
    for (let i = this.snakes.length - 1; i >= 0; i--) {
      const s = this.snakes[i]
      if (s.dead) {
        this.snakes.splice(i, 1)
        continue
      }
      // Giant rivals cover only a fraction of a mouthful in four ticks.
      // Stagger their food searches, preserving Magnet's pull per second.
      // The player, steering and collision checks still run at 120 Hz.
      const depth = s.layer - this.player.layer
      const interval = depth ? 6 : s !== this.player && s.layer >= 5 ? 4 : 1
      if (depth <= deepest && (this.tick + i) % interval === 0) {
        this.eat(s, STEP * interval)
      }
      if (s.layer > this.player.layer + deepest) {
        this.snakes.splice(i, 1)
        this.respawns.push(this.time + 1)
      }
    }
    // Ease zoom on the simulation clock so obstacle art and contact stay in
    // sync even during a large meal or when the display skips a frame.
    const target = 1 / zoomFactor(this.player.length)
    this.player.viewZoom = zoom + (target - zoom) * (1 - Math.exp(-3 * STEP))
    for (const s of this.snakes) {
      if (s.descending && s.layerGrace <= LAYER_GRACE - LANDING_DELAY) this.land(s)
    }
    for (let i = this.respawns.length - 1; i >= 0; i--) {
      if (this.respawns[i] <= this.time) {
        this.respawns.splice(i, 1)
        this.spawn()
      }
    }
    if (Math.floor(this.time) !== Math.floor(this.time - STEP)) {
      for (const field of this.fields.values()) field.expire(this.time)
      // Promotions can eventually move the entire population underwater.
      // Keep the nearest silhouettes and recycle spare slots near the player.
      const surplus = new Set()
      // Preserve the field that the player will drop back into.
      const home = this.player.layer + (this.player.floatLeft ? 1 : 0)
      DEPTH_COUNTS.forEach((target, i) => {
        const below = this.snakes.filter((s) => s.layer === home + i + 1)
        below.sort((a, b) => dist2(this.player, a) - dist2(this.player, b))
        for (const s of below.slice(target)) surplus.add(s)
      })
      // Keep a few rivals above in case a drain sends the player back up.
      let above = 0
      const cutoff = Math.max(3150, this.spawnRadius * 2) ** 2
      for (let i = this.snakes.length - 1; i >= 0; i--) {
        const s = this.snakes[i]
        if (
          s !== this.player &&
          (surplus.has(s) ||
            (s.layer < this.player.layer && ++above > 3) ||
            (dist2(this.player, s) > cutoff && s.path.every((pt) => dist2(this.player, pt) > cutoff)))
        ) {
          this.snakes.splice(i, 1)
          this.respawns.push(this.time)
        }
      }
    }
  }
}
