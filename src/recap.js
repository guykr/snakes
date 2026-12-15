import { SIZE } from './world.js'

// Explain a player death from the frozen world: what ended the run, where
// it touched the player, and what to circle. Reads state only, so the
// simulation and its fixed step stay untouched.
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

function nearest(snake, point) {
  let best = snake
  for (const sample of snake.path) if (dist2(sample, point) < dist2(best, point)) best = sample
  return best
}

export function deathRecap(world, events) {
  const p = world.player
  const death = events.find((e) => e.type === 'death' && e.snake === p)
  const ring = (s) => ({ x: s.x, y: s.y, radius: s.radius })
  // A hunter's head reached some part of the player's body.
  const hunter = death?.hunter
  if (hunter) {
    return { killer: hunter, name: hunter.name, ring: ring(hunter), ...middle(hunter, nearest(p, hunter)) }
  }
  if (world.reason === 'You ran into a rival') {
    // Include a rival that fell in the same step, such as a head-on crash.
    const rivals = new Set(world.snakes)
    for (const e of events) if (e.type === 'death') rivals.add(e.snake)
    rivals.delete(p)
    let killer = null
    for (const s of rivals) {
      if (s.layer !== p.layer) continue
      if (p.hits(s)) {
        killer = s
        break
      }
      if (!killer || dist2(nearest(s, p), p) < dist2(nearest(killer, p), p)) killer = s
    }
    if (killer) return { killer, name: killer.name, ring: ring(killer), ...middle(p, nearest(killer, p)) }
  }
  if (world.reason === 'You hit the spikes') {
    const spikes = world.obstaclesAt(p.layer)?.contact(p, p.radius)
    if (spikes) {
      const d = Math.sqrt(dist2(spikes, p)) || 1
      const x = p.x + ((spikes.x - p.x) * p.radius) / d,
        y = p.y + ((spikes.y - p.y) * p.radius) / d
      return { killer: null, name: 'Spikes', ring: ring(spikes), x, y }
    }
  }
  if (world.reason === 'You hit the border') {
    // Mark the closest point on the wall.
    const edges = [
      [p.x, { x: 0, y: p.y }],
      [p.y, { x: p.x, y: 0 }],
      [SIZE - p.x, { x: SIZE, y: p.y }],
      [SIZE - p.y, { x: p.x, y: SIZE }],
    ].sort((a, b) => a[0] - b[0])
    return { killer: null, name: 'Border', ring: null, ...edges[0][1] }
  }
  return { killer: null, name: '', ring: null, x: p.x, y: p.y }
}
