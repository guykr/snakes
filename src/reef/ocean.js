// Distances are relative to the current habitat. On evolution the camera pulls
// back and the new form starts among proportionally larger creatures.
export const STEP = 1 / 120
export const starters = ['Pip', 'Boba', 'Sunny']
export const species = [...starters, 'Puff', 'Manta', 'Shark', 'Sea Dragon']
export const goals = [6, 10, 14, 18, 22]
const population = 56
const tau = 2 * Math.PI
const distance = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
const turn = (angle, target, limit) => {
  const diff = Math.atan2(Math.sin(target - angle), Math.cos(target - angle))
  return angle + Math.max(-limit, Math.min(limit, diff))
}

export function creature(x, y, radius, kind, color, angle = 0) {
  return {
    x,
    y,
    radius,
    kind,
    color,
    angle,
    target: angle,
    speed: 0,
    rethink: 0,
    meals: 0,
    dead: false,
  }
}

export class Ocean {
  constructor(starter = 0, populate = true) {
    this.player = creature(0, 0, 28, starter, starter)
    this.level = 1
    this.growth = 0
    this.score = 0
    this.time = 0
    this.won = false
    this.events = []
    this.populate = populate
    this.arrive()
  }

  get goal() {
    return goals[this.level - 1]
  }

  arrive() {
    const p = this.player
    this.arrival = this.time
    this.animals = [p]
    if (!this.populate) return
    // A gentle first catch gives the player time to learn the size markers.
    const rotation = p.angle + (this.level === 1 ? 0 : (Math.random() - 0.5) * 1.8)
    const cos = Math.cos(rotation),
      sin = Math.sin(rotation)
    for (const [x, y, radius, kind, color, angle] of [
      [135, 0, 17, 2, 2, Math.PI],
      [285, -78, 21, 1, 3, 1.7],
      [105, 174, 14, 0, 4, 2],
      [-162, -114, 22, 3, 5, 0],
      [-60, -300, 38, 1, 1, 0.4],
      [370, 201, 43, 4, 4, 2.75],
      [-370, 100, 36, 3, 2, -0.5],
      [440, -142, 18, 2, 0, 2.9],
      [55, -144, 16, 1, 2, -0.3],
    ]) {
      const a = creature(
        p.x + x * cos - y * sin,
        p.y + x * sin + y * cos,
        radius,
        (kind + this.level - 1) % species.length,
        color,
        rotation + angle,
      )
      a.rethink = 1.2
      this.animals.push(a)
    }
    this.restock(true)
  }

  restock(initial = false) {
    const p = this.player
    // Replace distant swimmers outside the action, never on top of a hunter.
    for (let tries = 0; this.animals.length < population && tries < 180; tries++) {
      const angle = Math.random() * tau
      const min = initial ? 460 : 810
      const d = Math.sqrt(min ** 2 + Math.random() * (1060 ** 2 - min ** 2))
      const small = Math.random() < 0.84 - this.level * 0.05
      const radius = small
        ? 12 + Math.floor(Math.random() * 16)
        : 28 + Math.floor(Math.random() * 23)
      const kind = Math.floor(Math.random() * Math.min(4 + this.level, species.length))
      const a = creature(
        p.x + d * Math.cos(angle),
        p.y + d * Math.sin(angle),
        radius,
        kind,
        Math.floor(Math.random() * 6),
        angle + Math.PI,
      )
      // Keep the introductory route clear of randomly generated threats.
      if (initial && !small && a.x > p.x && Math.abs(a.y - p.y) < 230 && this.level === 1) continue
      if (this.animals.every((b) => distance(a, b) > (radius + b.radius + 30) ** 2))
        this.animals.push(a)
    }
  }

  steer(a) {
    let prey, threat
    let close = 145 ** 2,
      danger = 105 ** 2
    for (const other of this.animals) {
      if (other === a || other.dead) continue
      const d = distance(a, other)
      if (other.radius > a.radius && d < danger) {
        threat = other
        danger = d
      } else if (other.radius < a.radius && d < close) {
        prey = other
        close = d
      }
    }
    const target = threat || prey
    if (target) {
      a.target = Math.atan2(target.y - a.y, target.x - a.x) + (threat ? Math.PI : 0)
    } else {
      a.target = a.angle + (Math.random() - 0.5) * 1.4
    }
    a.rethink = 0.22 + Math.random() * 0.24
  }

  move(a) {
    const player = a === this.player
    if (!player && (a.rethink -= STEP) <= 0) this.steer(a)
    a.angle = turn(a.angle, a.target, STEP * (player ? 8 : 3))
    const speed = player ? (a.boost ? 265 : 132) : 47 + this.level * 8 + a.radius * 0.45
    a.speed += (speed - a.speed) * STEP * 9
    a.x += Math.cos(a.angle) * a.speed * STEP
    a.y += Math.sin(a.angle) * a.speed * STEP
  }

  contact(a, b) {
    const reach = a.radius + b.radius
    const d = distance(a, b)
    if (d > reach ** 2) return
    if (a.radius === b.radius) {
      const angle = Math.atan2(b.y - a.y, b.x - a.x)
      const push = (reach - Math.sqrt(d) + 1) / 2
      for (const [body, away] of [
        [a, angle + Math.PI],
        [b, angle],
      ]) {
        body.x += Math.cos(away) * push
        body.y += Math.sin(away) * push
        body.target = body.angle = away
      }
      if (a === this.player) this.events.push({ type: 'bounce' })
      return
    }
    const [hunter, prey] = a.radius > b.radius ? [a, b] : [b, a]
    prey.dead = true
    if (hunter !== this.player) {
      hunter.radius += 2
      if (++hunter.meals % 3 === 0 && hunter.kind < species.length - 1)
        hunter.kind = Math.max(starters.length, hunter.kind + 1)
      if (prey === this.player) this.events.push({ type: 'death', hunter })
      return
    }

    this.score++
    const gain = Math.min(this.goal - this.growth, Math.ceil(prey.radius / 12))
    this.growth += gain
    hunter.radius = 28 + (18 * this.growth) / this.goal
    this.events.push({ type: 'bite', prey, gain })
    if (this.growth < this.goal) return
    if (this.level === goals.length) {
      this.won = true
      return
    }
    this.level++
    this.growth = 0
    hunter.kind = starters.length + this.level - 2
    hunter.radius = 28
    this.events.push({ type: 'evolve' })
    this.arrive()
  }

  step() {
    if (this.player.dead || this.won) return
    this.time += STEP
    const group = this.animals
    for (const a of group) this.move(a)
    for (let i = 0; i < group.length; i++) {
      const a = group[i]
      for (let j = i + 1; j < group.length && !a.dead; j++) {
        const b = group[j]
        if (!b.dead) this.contact(a, b)
        // An evolution replaces the whole habitat. No old rivals may follow.
        if (this.animals !== group || this.player.dead || this.won) return
      }
    }
    this.animals = group.filter((a) => !a.dead && distance(a, this.player) < 1120 ** 2)
    if (this.populate) this.restock()
  }
}
