import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Snake, World, SIZE, arenaFor, layerStart } from '../src/world.js'
import { FoodGrid } from '../src/food.js'
import { deathRecap } from '../src/recap.js'

function death(setup) {
  const w = new World(0, false),
    p = w.player
  const rivals = setup(p, w)
  w.snakes.push(...rivals)
  w.step()
  assert.ok(p.dead)
  return { w, p, rivals, recap: deathRecap(w, w.events) }
}

test('a bite names the hunter and marks where its head met the body', () => {
  const { p, rivals, recap } = death((p) => {
    const mid = p.path[p.path.length >> 1]
    const giant = new Snake(mid.x, mid.y, p.angle + Math.PI / 2, 1, 110)
    giant.name = 'Nova'
    return [giant]
  })
  assert.equal(recap.killer, rivals[0])
  assert.equal(recap.name, 'Nova')
  assert.deepEqual(recap.ring, { x: rivals[0].x, y: rivals[0].y, radius: rivals[0].radius })
  // The contact sits on the body, far from the player's own head.
  assert.ok(Math.hypot(recap.x - rivals[0].x, recap.y - rivals[0].y) < rivals[0].radius)
  assert.ok(Math.hypot(recap.x - p.x, recap.y - p.y) > 60)
})

test('running into a body names that rival at the player head', () => {
  const { p, rivals, recap } = death((p) => {
    const wall = new Snake(p.x, p.y + 115, Math.PI / 2, 3)
    wall.name = 'Pip'
    const bystander = new Snake(p.x + 600, p.y, 0, 2)
    bystander.name = 'Kai'
    return [wall, bystander]
  })
  assert.equal(recap.name, 'Pip')
  assert.equal(recap.killer, rivals[0])
  assert.ok(Math.hypot(recap.x - p.x, recap.y - p.y) < p.radius + rivals[0].radius)
})

test('a crash blames the solid body, not a Ghost crossed first', () => {
  const { rivals, recap } = death((p) => {
    // Both bodies cross the head. Kai comes first but can't be hit.
    const kai = new Snake(p.x + 4, p.y + 115, Math.PI / 2, 3)
    kai.name = 'Kai'
    kai.effects.ghost = 3
    const pip = new Snake(p.x - 4, p.y + 115, Math.PI / 2, 2)
    pip.name = 'Pip'
    return [kai, pip]
  })
  assert.equal(recap.killer, rivals[1])
  assert.equal(recap.name, 'Pip')
})

test('a blocker that dives in the same step keeps the blame and the contact', () => {
  const { w, p, rivals, recap } = death((p, w) => {
    const pip = new Snake(p.x, p.y + 115, Math.PI / 2, 3, 149)
    pip.name = 'Pip'
    const kai = new Snake(p.x + 600, p.y, 0, 2)
    kai.name = 'Kai'
    // Pip's meal after the collision takes her past 150 points.
    w.food = new FoodGrid()
    w.food.add({ x: pip.x, y: pip.y, color: 0, value: 2 })
    return [pip, kai]
  })
  assert.equal(rivals[0].layer, 2)
  assert.notEqual(rivals[0].layer, p.layer)
  assert.equal(recap.name, 'Pip')
  assert.ok(Math.hypot(recap.x - p.x, recap.y - p.y) < p.radius + rivals[0].radius)
  assert.equal(w.events.find((e) => e.snake === p).cause.by, rivals[0])
})

test('a head-on crash still names the rival removed in the same step', () => {
  const { w, rivals, recap } = death((p) => {
    const twin = new Snake(p.x + 25, p.y, Math.PI, 2, 1)
    twin.name = 'Echo'
    return [twin]
  })
  assert.ok(rivals[0].dead)
  assert.ok(!w.snakes.includes(rivals[0]))
  assert.equal(recap.name, 'Echo')
})

test('the border recap marks the nearest wall without a killer', () => {
  const w = new World(0, false),
    p = w.player
  p.x = SIZE - 5
  w.step()
  const recap = deathRecap(w, w.events)
  assert.equal(w.reason, 'You hit the border')
  assert.deepEqual(
    { killer: recap.killer, name: recap.name, ring: recap.ring, x: recap.x },
    { killer: null, name: 'Border', ring: null, x: SIZE },
  )
})

test('a deep border replay marks the expanded wall', () => {
  const w = new World(0, false)
  const { min, max } = arenaFor(7)
  w.player = w.snakes[0] = new Snake(max - 5, min + 5000, 0, 0, layerStart(7), 120)
  w.step()
  const recap = deathRecap(w, w.events)
  assert.equal(recap.name, 'Border')
  assert.equal(recap.x, max)
  assert.equal(recap.y, w.player.y)
})

test('spikes stay marked at their size on impact after the zoom moves on', () => {
  const w = new World(0, false)
  w.populated = true
  const probe = new Snake(0, 0, 0, 0, 275)
  w.player = probe
  const o = w.obstaclesAt(probe.layer).items.find((i) => i.type === 'spikes' && Math.abs(i.x - SIZE / 2) < 2000)
  const p = new Snake(o.x - probe.radius - o.radius * 0.9, o.y, 0, 0, 275)
  w.player = p
  w.snakes = [p]
  w.food = new FoodGrid()
  const radius = o.radius
  w.step()
  assert.equal(w.reason, 'You hit the spikes')
  // A zoom change, as after a drain, shrinks the live obstacle away from
  // the head. The recap keeps the spike as it was hit.
  p.viewZoom *= 1.2
  w.obstaclesAt(p.layer)
  assert.ok(o.radius < radius * 0.85)
  assert.equal(w.obstaclesAt(p.layer).contact(p, p.radius), undefined)
  const recap = deathRecap(w, w.events)
  assert.equal(recap.name, 'Spikes')
  assert.deepEqual(recap.ring, { x: o.x, y: o.y, radius })
  assert.ok(Math.abs(Math.hypot(recap.x - p.x, recap.y - p.y) - p.radius) < 1e-9)
})
