import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Snake, World, SIZE } from '../src/world.js'
import { deathRecap } from '../src/recap.js'

function death(setup) {
  const w = new World(0, false),
    p = w.player
  const rivals = setup(p)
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
