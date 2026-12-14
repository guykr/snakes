import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diveFrame } from '../src/dive.js'
import { LAYER_GRACE, Snake } from '../src/world.js'

test('a descent starts at full size, leads with the head, then settles before contact resumes', () => {
  const player = new Snake(500, 500, 0, 0, 149)
  player.changeScore(1)
  const start = diveFrame(player, 1)
  assert.equal(start.zoom, 1)
  assert.equal(start.surface, 1)
  assert.equal(start.scaleAt(0), 1)
  player.layerGrace = LAYER_GRACE - 0.32
  const drop = diveFrame(player, 1)
  const head = drop.zoom * drop.scaleAt(0)
  const tail = drop.zoom * drop.scaleAt(12 * player.radius)
  assert.ok(head < 0.7 && tail > 0.95 && drop.surface > 1)
  player.layerGrace = LAYER_GRACE - 0.94
  const end = diveFrame(player, 1)
  assert.ok(end.zoom > 0.999 && end.opacity === 0)
  player.layerGrace = 0.2
  assert.equal(diveFrame(player, 1), null)
})

test('no dive on an ascent, death, normal play or with motion disabled', () => {
  const player = new Snake(500, 500, 0, 0, 149)
  assert.equal(diveFrame(player, 1), null)
  player.changeScore(1)
  assert.equal(diveFrame(player, null), null)
  player.dead = true
  assert.equal(diveFrame(player, 1), null)
  player.dead = false
  player.changeScore(-1)
  assert.equal(diveFrame(player, 2), null)
})
