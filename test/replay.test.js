import test from 'node:test'
import assert from 'node:assert/strict'
import { Snake, World } from '../src/world.js'
import { DeathReplay } from '../src/replay.js'

function run(w) {
  const replay = new DeathReplay()
  replay.record(w)
  for (let i = 0; i < 500 && !w.player.dead; i++) {
    w.step()
    replay.record(w)
  }
  assert.ok(w.player.dead)
  return replay
}

test('replay bounds history, slows into the exact border hit and leaves live state frozen', () => {
  const w = new World(0, false)
  w.player = new Snake(440, 500, Math.PI, 0)
  w.snakes = [w.player]
  const tape = run(w)
  const before = structuredClone(w)
  assert.ok(tape.frames.length <= 26)
  const frozen = tape.sample(0.47)
  assert.ok(frozen.holding)
  assert.equal(frozen.rewinding, false)
  assert.equal(frozen.time, w.time)
  assert.equal(frozen.player.dead, false)
  assert.deepEqual(frozen.player, tape.sample(0).player)
  assert.ok(tape.sample(0.64).rewinding)
  assert.ok(Math.abs(tape.sample(0.8).time - w.time + 1.2) < 1e-8)
  const t = (elapsed) => tape.sample(elapsed).time
  assert.ok(t(1) - t(0.8) > t(2.6) - t(2.4))
  const end = tape.sample(3.3)
  assert.equal(end.time, w.time)
  assert.equal(end.player.x, w.player.x)
  assert.equal(end.player.dead, true)
  assert.deepEqual(structuredClone(w), before)
})

test('both snakes survive in the footage until their head-on collision', () => {
  const w = new World(0, false)
  const p = w.player
  p.angle = p.target = 0
  const rival = new Snake(p.x + 180, p.y, Math.PI, 1)
  rival.think = 5
  w.snakes.push(rival)
  const tape = run(w)
  assert.equal(w.snakes.length, 0)
  assert.equal(tape.sample(0.5).snakes.filter(s => !s.dead).length, 2)
  assert.equal(tape.sample(3).snakes.filter(s => s.dead).length, 2)
})

test('a hunter biting behind the head moves the focal point to the body', () => {
  const w = new World(0, false)
  w.player = new Snake(500, 500, 0, 0)
  const hunter = new Snake(430, 435, Math.PI / 2, 2, 140)
  hunter.think = 5
  w.snakes = [w.player, hunter]
  const tape = run(w)
  assert.ok(tape.hit.x < w.player.x - 60)
  assert.ok(Math.abs(tape.hit.x - hunter.x) < 6)
  assert.equal(tape.sample(3).snakes.length, 2)
})

test('new layers and new lives clear previous footage, including displaced trails', () => {
  const tape = new DeathReplay()
  const w = new World(0, false)
  tape.record(w)
  const x = w.player.path[0].x
  w.player.path[0].x += 80
  assert.equal(tape.sample(0).player.path[0].x, Math.fround(x))
  w.player.score = 200
  w.step()
  tape.record(w)
  assert.equal(tape.frames.length, 1)
  w.player.x = 1
  w.step()
  tape.record(w)
  assert.equal(tape.sample(1).player.dead, true)
  assert.ok(w.revive())
  tape.record(w)
  assert.equal(tape.frames.length, 1)
  assert.equal(tape.sample(1).player.dead, false)
})
