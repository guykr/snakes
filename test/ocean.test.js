import test from 'node:test'
import assert from 'node:assert/strict'
import { Ocean, creature, goals } from '../src/reef/ocean.js'

function touch(ocean, radius, side = 1) {
  const { x, y } = ocean.player
  const target = creature(x + side * 10, y, radius, 1, 1)
  ocean.animals.push(target)
  ocean.step()
  return target
}

test('contact from behind eats even a slightly smaller rival and grows immediately', () => {
  const ocean = new Ocean(2, false)
  const prey = touch(ocean, 27.99, -1)
  assert.ok(prey.dead)
  assert.ok(ocean.player.radius > 28)
  assert.equal(ocean.score, 1)
  assert.equal(ocean.growth, 3)
  assert.equal(ocean.animals.length, 1)
  assert.equal(touch(ocean, 30).dead, true)
  assert.equal(ocean.level, 2)
})

test('ties separate, larger swimmers eat you and end the run', () => {
  const ocean = new Ocean(0, false)
  const tie = touch(ocean, 28)
  assert.ok(Math.hypot(tie.x - ocean.player.x, tie.y - ocean.player.y) > 56)
  assert.equal(tie.dead, false)
  assert.equal(ocean.player.dead, false)
  const hunter = touch(ocean, 28.01)
  assert.ok(ocean.player.dead)
  assert.ok(hunter.radius > 28.01)
  assert.equal(ocean.score, 0)
  const time = ocean.time
  ocean.step()
  assert.equal(ocean.time, time)
})

test('rivals hunt and grow using the same size comparison', () => {
  const ocean = new Ocean(0, false)
  const big = creature(100, 0, 20, 2, 3)
  const little = creature(100, 0, 19, 0, 0)
  ocean.animals.push(little, big)
  ocean.step()
  assert.ok(little.dead)
  assert.ok(big.radius > 20)
  assert.equal(ocean.score, 0)
})

test('each evolution changes form, clears prior contacts, and leads to victory', () => {
  const ocean = new Ocean(1, false)
  const forms = [1]
  for (const goal of goals) {
    assert.equal(ocean.goal, goal)
    for (let i = 1; i < goal; i++) touch(ocean, 10)
    const p = ocean.player
    ocean.animals.push(creature(p.x, p.y, 10, 1, 1))
    const danger = touch(ocean, 60)
    assert.ok(!p.dead && !danger.dead)
    if (!ocean.won) {
      assert.equal(ocean.growth, 0)
      assert.deepEqual(ocean.animals, [p])
      forms.push(p.kind)
    }
  }
  assert.deepEqual(forms, [1, 3, 4, 5, 6])
  assert.equal(
    ocean.score,
    goals.reduce((sum, n) => sum + n),
  )
  assert.ok(ocean.won)
})

test('a fresh start consistently puts prey in reach', () => {
  const ocean = new Ocean()
  for (let i = 0; i < 115; i++) ocean.step()
  assert.ok(ocean.score > 0)
  assert.equal(ocean.player.dead, false)
})

test('a rival evolves on its third catch and keeps its color', () => {
  const ocean = new Ocean(0, false)
  const rival = creature(200, 0, 26, 0, 2)
  ocean.animals.push(rival)
  for (let i = 0; i < 3; i++) {
    ocean.animals.push(creature(rival.x, rival.y, 14, 1, 1))
    ocean.step()
  }
  assert.equal(rival.kind, 3)
  assert.equal(rival.color, 2)
  assert.equal(rival.radius, 32)
})
