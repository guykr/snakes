import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World, Snake, SIZE, STEP, LAYER_GRACE, FLOAT_SECONDS } from '../src/world.js'
import { FoodGrid } from '../src/food.js'
import { liftFrame, diveFrame } from '../src/dive.js'

// Approach a real obstacle from the left, with no other pickups or rivals.
function approach(type, score = 275) {
  const w = new World(0, false)
  w.populated = true
  const s = new Snake(0, 0, 0, 0, score)
  const field = w.obstaclesAt(s.layer)
  const o = field.items.find((item) => item.type === type && Math.abs(item.x - SIZE / 2) < 2000)
  w.player = new Snake(o.x - s.radius - o.radius * (type === 'spikes' ? 0.9 : 1), o.y, 0, 0, score)
  w.snakes = [w.player]
  w.food = new FoodGrid()
  return { w, p: w.player, o }
}

test('obstacles start on Layer 2, scale with depth and only respond to the active layer', () => {
  const { w, p, o } = approach('spikes')
  assert.equal(w.obstaclesAt(1), null)
  assert.equal(w.obstaclesAt(2).contact(o, 0), o)
  assert.ok(w.obstaclesAt(5).radius > o.radius)
  p.score = 40
  w.step()
  assert.ok(!p.dead)
})

test('a regular repeller hit bounces outward once, without changing score or depth', () => {
  const { w, p } = approach('repeller')
  const start = p.x
  w.step()
  assert.ok(Math.cos(p.angle) < 0)
  p.target = 0
  for (let i = 0; i < 10; i++) w.step()
  assert.ok(p.x < start)
  assert.equal(p.layer, 2)
  assert.equal(p.score, 275)
  assert.deepEqual(w.events.map((e) => e.type), ['bounce'])
})

test('a boosted launch lets you eat on the upper layer and land at your updated size', () => {
  const { w, p } = approach('repeller', 599)
  const meal = { x: p.x, y: p.y, value: 5, expires: 30 }
  w.food.add(meal)
  w.foodAt(1).add({ ...meal, value: 2 })
  p.boost = true
  w.step()
  assert.equal(p.layer, 1)
  assert.equal(p.layerGrace, LAYER_GRACE)
  assert.equal(p.floatLeft, FLOAT_SECONDS)
  assert.equal(p.score, 601)
  assert.ok(w.foodAt(2).drops.has(meal))
  assert.equal(w.events[0].type, 'lift')
  assert.equal(liftFrame(p, 2).opacity, 1)
  p.boost = false
  for (let i = 1; i < Math.round(FLOAT_SECONDS / STEP); i++) w.step()
  assert.equal(p.layer, 1)
  assert.equal(liftFrame(p, 2), null)
  assert.equal(w.waves.length, 0)
  w.step()
  assert.equal(p.floatLeft, 0)
  assert.equal(p.layer, 3)
  assert.equal(p.layerGrace, LAYER_GRACE)
  assert.ok(diveFrame(p, 1))
  for (let i = 0; i < 55; i++) w.step()
  assert.deepEqual(w.waves.map((wave) => wave.layer), [3])
})

test('a second ram during a float cannot chain lifts or restart the clock', () => {
  const { w, p } = approach('repeller', 900)
  p.boost = true
  w.step()
  assert.equal(p.layer, 2)
  p.layerGrace = 0
  const o = w.obstaclesAt(2).items.find((item) => item.type === 'repeller')
  p.x = o.x - o.radius - p.radius
  p.y = o.y
  w.step()
  assert.ok(Math.cos(p.angle) < 0)
  assert.equal(p.layer, 2)
  assert.ok(p.floatLeft < FLOAT_SECONDS)
})

test('spikes respect arrival protection, kill through Ghost, and allow Second Chance', () => {
  const { w, p } = approach('spikes')
  p.activate('ghost')
  p.layerGrace = 2 * STEP
  w.step()
  assert.ok(!p.dead)
  w.step()
  assert.ok(p.dead)
  assert.equal(w.reason, 'You hit the spikes')
  assert.ok(w.food.drops.size > 0)
  assert.ok(w.revive())
  assert.ok(!w.obstaclesAt(2).contact(w.player, w.player.radius))
  assert.equal(w.food.drops.size, 0)
})
