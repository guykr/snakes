import { FoodGrid, TILE } from '../src/food.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Snake,
  World,
  STEP,
  SIZE,
  arenaFor,
  cameraScale,
  POWERS,
  layerStart,
  LAYER_GRACE,
  OPENING_GRACE,
  VIEW_RADIUS,
} from '../src/world.js'

function empty() {
  return new World(0, false)
}

test('body contact kills only the colliding head and drops food along the path', () => {
  const w = empty(),
    p = w.player
  const rival = new Snake(p.x, p.y + 115, Math.PI / 2, 3)
  w.snakes.push(rival)
  w.step()
  assert.ok(p.dead)
  assert.equal(rival.dead, false)
  assert.equal(w.food.drops.size, Math.ceil(p.path.length / 3))
  Array.from(w.food.drops).forEach((f, i) => {
    assert.equal(f.x, p.path[i * 3].x)
    assert.equal(f.y, p.path[i * 3].y)
    assert.equal(f.value, 3)
  })
})

test('similar-size head-on collisions kill both snakes simultaneously and larger snakes drop more', () => {
  const w = empty(),
    p = w.player
  const big = new Snake(p.x + 25, p.y, Math.PI, 2, 73)
  w.snakes.push(big)
  w.step()
  assert.equal(w.snakes.length, 0)
  assert.ok(
    Array.from(w.food.drops).filter((f) => f.color === 2).length >
      Array.from(w.food.drops).filter((f) => f.color === 0).length,
  )
})

test('all borders are lethal, including when ghosted', () => {
  for (const [x, y] of [
    [12, 600],
    [SIZE - 12, 600],
    [600, 12],
    [600, SIZE - 12],
  ]) {
    const w = empty()
    Object.assign(w.player, { x, y })
    w.player.effects.ghost = 3
    w.step()
    assert.ok(w.player.dead)
  }
})

test('a boosted giant can cross the original walls in all directions before hitting its own border', () => {
  assert.equal(arenaFor(1).size, SIZE)
  assert.equal(arenaFor(2).size, SIZE)
  for (let layer = 3; layer <= 9; layer++) {
    assert.ok(arenaFor(layer).size > arenaFor(layer - 1).size)
  }
  for (const layer of [6, 7]) {
    const { size, min, max } = arenaFor(layer)
    assert.ok(size >= SIZE * (layer === 6 ? 4 : 7))
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const w = empty()
      const p = new Snake(SIZE / 2, SIZE / 2, angle, 0, layerStart(layer + 1) - 1, 120)
      w.player = w.snakes[0] = p
      p.boost = true
      p.effects.ghost = 30
      while (!p.dead && w.time < 15) w.step()
      assert.ok(w.time > 7 && p.dead)
      assert.equal(w.reason, 'You hit the border')
      assert.ok(Math.min(p.x - min, p.y - min, max - p.x, max - p.y) <= p.radius)
      assert.ok([...w.food.drops].every(f => f.x >= min && f.x <= max && f.y >= min && f.y <= max))
    }
  }
})

test('a dive keeps the live position, and a drain from the outer region leaves room to turn', () => {
  const w = empty()
  const x = arenaFor(6).max - 2000
  const p = new Snake(x, x, 0, 0, layerStart(7) - 1, 360)
  w.player = w.snakes[0] = p
  p.changeScore(1)
  assert.deepEqual([p.layer, p.x, p.y], [7, x, x])
  p.translate(18000, 18000)
  const tail = p.path[0]
  p.changeScore(-1)
  assert.equal(p.layer, 6)
  assert.equal(p.x - tail.x, 360)
  assert.ok(p.minX <= tail.x && p.maxX >= p.x)
  p.boost = true
  for (let i = 0; i < LAYER_GRACE / STEP; i++) w.step()
  assert.ok(!p.dead && p.x < arenaFor(6).max - p.radius)
})

test('ghost allows passing through a rival, own body is always safe', () => {
  const w = empty(),
    p = w.player
  p.path[0] = { x: p.x, y: p.y }
  w.step()
  assert.equal(p.dead, false)
  p.effects.ghost = STEP * 1.5
  w.snakes.push(new Snake(p.x, p.y + 95, Math.PI / 2, 1))
  w.step()
  assert.equal(p.dead, false)
  w.step()
  assert.ok(p.dead)
})

test('powers start on pickup, stack, and expire; double applies to debris too', () => {
  const w = empty(),
    p = w.player
  for (const power of Object.keys(POWERS)) {
    w.food = new FoodGrid([{ x: p.x, y: p.y, power }])
    w.step()
    assert.equal(p.effects[power], POWERS[power])
  }
  const far = { x: p.x + 110, y: p.y, value: 1 }
  w.food = new FoodGrid([{ x: p.x, y: p.y, value: 3, expires: 5 }, far])
  const before = far.x
  w.step()
  assert.equal(p.score, 6)
  assert.ok(far.x < before)
  for (let i = 0; i < 1250; i++) p.move(STEP)
  assert.deepEqual(Object.values(p.effects), [0, 0, 0])
})

test('growth extends the distance trail, zooms out and keeps growing beyond field scale', () => {
  const w = empty(),
    p = w.player
  const initial = p.path.length,
    scale = () => cameraScale(p, 1300, 800)
  const start = scale(),
    radius = p.radius
  w.food = new FoodGrid(Array.from({ length: 100 }, () => ({ x: p.x, y: p.y, value: 1, expires: 8 })))
  w.step()
  assert.equal(p.score, 100)
  assert.ok(p.radius > radius * 1.7)
  assert.ok(p.radius * scale() > radius * start)
  assert.ok(scale() < start)
  for (let i = 0; i < 500; i++) p.move(STEP)
  assert.ok(p.path.length > initial * 3)
  p.score = 100000
  const len = p.length
  p.score++
  assert.ok(p.length > len)
  assert.ok(scale() > 0)
})

test('boost ramps up and releases, with fixed spacing and bounded turn rate', () => {
  const p = new Snake(200, 200, 0, 1)
  p.boost = true
  p.target = Math.PI / 2
  p.move(STEP)
  assert.ok(p.angle > 0 && p.angle < 0.1)
  for (let i = 0; i < 60; i++) p.move(STEP)
  assert.ok(p.speed > 320)
  p.boost = false
  for (let i = 0; i < 60; i++) p.move(STEP)
  assert.ok(p.speed < 159)
  p.path
    .slice(1)
    .forEach((q, i) =>
      assert.ok(Math.abs(Math.hypot(q.x - p.path[i].x, q.y - p.path[i].y) - 6) < 0.00001),
    )
})

test('player quarter-turns stay quick at any size and stop on the requested heading', () => {
  for (const score of [0, 100, 5000, 20000]) {
    for (const boost of [false, true]) {
      const w = empty()
      const p = new Snake(SIZE / 2, SIZE / 2, Math.PI * 0.75, 0, score, 400)
      w.player = w.snakes[0] = p
      p.boost = boost
      p.target = -Math.PI * 0.75 // Short turn across the ±π boundary.
      const end = Math.PI * 1.25
      const steps = boost ? 21 : 25
      for (let i = 1; i <= steps; i++) {
        const before = p.angle
        w.step()
        assert.ok(p.angle > before && p.angle - before < 0.08)
        if (i < steps) assert.ok(p.angle < end)
      }
      assert.ok(Math.abs(p.angle - end) < 1e-9)
      w.step()
      assert.ok(Math.abs(p.angle - end) < 1e-9)
    }
  }
})

test('food, drops and powers follow head size without changing starting reach', () => {
  for (const score of [0, 100, 5000, 20000]) {
    const w = empty()
    const p = w.player
    p.score = score
    const reach = (21 * p.radius) / 15
    const snack = { x: p.x + reach - 0.1, y: p.y, value: 1 }
    const pile = { x: p.x, y: p.y - reach + 0.1, value: 3, expires: 20 }
    const missed = { x: p.x, y: p.y + reach + 0.1, value: 1 }
    const power = { x: p.x - reach - 10.9, y: p.y, power: 'ghost' }
    const outside = { x: p.x + reach + 11.1, y: p.y, power: 'double' }
    w.food = new FoodGrid([snack, pile, missed, power, outside])
    w.eat(p)
    assert.equal(p.score, score + 4)
    assert.equal(p.effects.ghost, POWERS.ghost)
    assert.equal(p.effects.double, 0)
    assert.ok(w.food.near(p, reach + 1).includes(missed))
    assert.equal(w.food.drops.size, 0)
  }
})

test('a giant Magnet pulls food beyond pickup range without pulling powers', () => {
  const w = empty()
  const p = w.player
  p.score = 20000
  p.activate('magnet')
  const food = { x: p.x + p.pickupRadius + 120, y: p.y, value: 1 }
  const power = { x: food.x, y: p.y, power: 'ghost' }
  w.food = new FoodGrid([food, power])
  w.eat(p)
  assert.equal(p.score, 20000)
  assert.equal(food.x, power.x - STEP * 450)
  assert.equal(p.effects.ghost, 0)
})

test('food remains reachable across grid boundaries and debris expires only once', () => {
  const drop = { x: 199, y: 600, value: 3, expires: 36 }
  const far = { x: SIZE - 42, y: 200, value: 1 }
  const grid = new FoodGrid([drop, far])
  const point = { x: 210, y: 600 }
  assert.deepEqual(grid.near(point, 15), [drop])
  grid.pull(drop, point, 0.5)
  assert.ok(drop.x > 200)
  assert.deepEqual(grid.near(point, 200), [drop])
  assert.deepEqual(grid.near(point, 7), [drop])
  grid.expire(36)
  assert.deepEqual(grid.near(point, 200), [])
  assert.deepEqual(grid.near(far, 15), [far])
})

test('rivals repopulate after crossing into a distant part of the arena', () => {
  const w = new World()
  assert.equal(SIZE, 22800)
  const p = w.player
  w.snakes[0] = w.player = new Snake(1450, SIZE - 1450, 0, p.color)
  w.time = 0.999
  w.step()
  w.step()
  assert.ok(w.snakes.length > 10)
  assert.ok(w.food.near(w.player, 950).length > 50)
})

test('a snake exactly three times as long eats a smaller body and leaves reduced drops', () => {
  const w = empty(),
    p = w.player
  p.score = 74
  const small = new Snake(p.x, p.y + 115, Math.PI / 2, 3)
  w.snakes.push(small)
  assert.equal(p.length, small.length * 3)
  assert.equal(w.leader, p)
  w.step()
  assert.ok(small.dead)
  assert.ok(!p.dead)
  const bite = w.events.find((e) => e.hunter === p)
  assert.equal(bite.gain, Math.ceil(small.path.length / 3))
  assert.ok(p.score >= 74 + bite.gain)
  assert.ok(w.food.drops.size > 0)
  for (const d of w.food.drops) assert.equal(d.value, 2)
})

test('a giant rival wins a head-on bite and the player sees who ate them', () => {
  const w = empty(),
    p = w.player
  const giant = new Snake(p.x + 25, p.y, Math.PI, 1, 110)
  giant.name = 'Nova'
  w.snakes.push(giant)
  w.step()
  assert.equal(w.reason, 'Nova ate you')
  assert.equal(w.leader, giant)
  assert.ok(giant.score > 110)
})

test('rivals cannot bite a new run until the opening grace ends', () => {
  assert.equal(new World().player.biteGrace, OPENING_GRACE)
  // A giant head crosses the middle of the player's body.
  const cross = (grace) => {
    const w = empty(),
      p = w.player
    p.biteGrace = grace
    const mid = p.path[p.path.length >> 1]
    const giant = new Snake(mid.x, mid.y, p.angle + Math.PI / 2, 1, 110)
    giant.name = 'Nova'
    w.snakes.push(giant)
    return { w, p, giant }
  }
  const early = cross(OPENING_GRACE)
  assert.equal(early.giant.canEat(early.p), false)
  early.w.step()
  // During the grace a hunter is just another rival, so its head crashes.
  assert.equal(early.p.dead, false)
  assert.ok(early.giant.dead)
  assert.equal(early.p.biteGrace, OPENING_GRACE - STEP)

  const late = cross(STEP / 2)
  late.w.step()
  assert.equal(late.p.biteGrace, 0)
  assert.ok(late.p.dead)
  assert.equal(late.w.reason, 'Nova ate you')
})

test('ghost prevents bites in either direction', () => {
  for (const index of [0, 1]) {
    const w = empty(),
      p = w.player
    w.snakes.push(new Snake(p.x + 25, p.y, Math.PI, 1, 90))
    w.snakes[index].effects.ghost = 3
    w.step()
    assert.equal(w.snakes.length, 2)
    assert.equal(w.food.drops.size, 0)
  }
})

test('the crown changes hands on growth and death', () => {
  const w = empty(),
    p = w.player
  const rival = new Snake(1200, 1500, 0, 1, 5)
  w.snakes.push(rival)
  assert.equal(w.leader, rival)
  p.score = 6
  assert.equal(w.leader, p)
  p.x = 4
  w.step()
  assert.equal(w.leader, rival)
})

test('consecutive growth pickups multiply food in the same step and add full time', () => {
  const w = empty(),
    p = w.player
  p.activate('double')
  for (let i = 0; i < 360; i++) p.move(STEP)
  const food = { x: p.x, y: p.y, value: 3, expires: 60 }
  w.food = new FoodGrid([food, { x: p.x, y: p.y, power: 'double' }])
  w.eat(p)
  assert.equal(p.score, 12)
  assert.equal(p.growthMultiplier, 4)
  assert.ok(Math.abs(p.effects.double - 17) < 1e-8)
  p.activate('double')
  p.activate('double')
  assert.equal(p.growthMultiplier, 8)
  assert.ok(Math.abs(p.effects.double - 37) < 1e-8)
  for (let i = 0; i < 37 * 120; i++) p.move(STEP)
  assert.equal(p.growthMultiplier, 1)
  p.activate('double')
  assert.equal(p.growthMultiplier, 2)
})

test('magnet strength compounds independently of ghost, then resets', () => {
  const w = empty(),
    p = w.player
  const pellet = { x: p.x + 240, y: p.y, value: 1 }
  w.food.add(pellet)
  p.activate('magnet')
  w.eat(p)
  assert.equal(pellet.x, p.x + 240)
  p.activate('magnet')
  p.activate('ghost')
  p.activate('ghost')
  w.eat(p)
  assert.equal(pellet.x, p.x + 240 - STEP * 450 * 1.5)
  assert.equal(p.effects.magnet, 18)
  assert.equal(p.effects.ghost, 12)
  p.activate('magnet')
  p.activate('magnet')
  assert.equal(p.magnetMultiplier, 2.25)
  for (let i = 0; i < 12 * 120; i++) p.move(STEP)
  assert.equal(p.effects.ghost, 0)
  assert.equal(p.magnetMultiplier, 2.25)
  for (let i = 0; i < 24 * 120; i++) p.move(STEP)
  assert.equal(p.magnetMultiplier, 0)
})

test('growth powers compound on the instant part of a bite', () => {
  const w = empty(),
    p = w.player
  p.activate('double')
  p.activate('double')
  const rival = new Snake(500, 500, 0, 2)
  w.kill(rival, '', p)
  assert.equal(p.score, 4 * Math.ceil(rival.path.length / 3))
})

test('zoomed-out movement and boost keep pace on desktop and mobile', () => {
  const tiny = new Snake(500, 500, 0, 1)
  for (const score of [100, 1000, 5000, 10000]) {
    const s = new Snake(11000, 11000, 0, 1, score, 400)
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ]) {
      const ratio = (s.speed * cameraScale(s, w, h)) / (tiny.speed * cameraScale(tiny, w, h))
      assert.ok(ratio >= 1 && ratio <= 1.12)
    }
    const cruise = s.speed
    s.boost = true
    for (let j = 0; j < 60; j++) s.move(STEP)
    assert.ok(s.speed > 2 * cruise)
    assert.ok(Math.hypot(s.x - s.path.at(-1).x, s.y - s.path.at(-1).y) < 6)
    for (let i = 1; i < s.path.length; i++) {
      assert.ok(
        Math.abs(Math.hypot(s.path[i].x - s.path[i - 1].x, s.path[i].y - s.path[i - 1].y) - 6) < 1e-6,
      )
    }
    s.boost = false
    for (let j = 0; j < 60; j++) s.move(STEP)
    assert.ok(Math.abs(s.speed - cruise) < 1)
  }
})

test('a rival cuts across the projected route then flees when edible', () => {
  const w = empty(),
    p = w.player
  p.angle = 0
  w.time = 12
  const rival = new Snake(p.x + 140, p.y - 200, Math.PI / 2, 1, 10)
  w.snakes.push(rival)
  w.steer(rival)
  assert.ok(Math.abs(rival.target - Math.PI / 2) < 0.2)
  assert.ok(rival.boost)
  p.score = 130
  rival.y = p.y - 10
  rival.angle = 0
  w.steer(rival)
  assert.ok(Math.cos(rival.target) > 0.8)
})

test('big drops spread across the trail with no gaps along its length and preserve value', () => {
  const w = empty()
  w.player.score = 150
  const big = new Snake(7000, 7000, 0, 3, 500)
  w.kill(big, '')
  const drops = [...w.food.drops]
  assert.equal(drops.reduce((sum, f) => sum + f.value, 0), Math.ceil(big.path.length / 3) * 3)
  assert.ok(drops.every((f) => f.size > 8.5 && f.color === 3 && !f.power))
  const first = drops[0]
  assert.equal(first.x, big.path[0].x)
  assert.equal(drops.at(-1).x, big.x)
  assert.ok(drops.some((f) => f.y > big.y + big.radius / 2))
  assert.ok(drops.some((f) => f.y < big.y - big.radius / 2))
  for (let i = 1; i < drops.length; i++) {
    const dx = drops[i].x - drops[i - 1].x
    assert.ok(dx > 0 && dx <= drops[i].size + drops[i - 1].size)
  }
  const eater = new Snake(first.x, first.y, 0, 1, 150)
  w.eat(eater)
  assert.ok(eater.score > 150)
  w.food.expire(36)
  assert.equal(w.food.drops.size, 0)
  assert.equal(w.food.maxDropSize, 0)
})

test('a giant leaves larger balls along bends and a bite preserves the remaining two thirds', () => {
  const w = empty()
  const giant = new Snake(12000, 12000, 0, 1, 3041, 3000)
  const hunter = new Snake(8000, 8000, 0, 2, 9400, 200)
  const bend = 900
  giant.path.forEach((point, i) => {
    const a = (i * 6) / bend
    point.x = 12000 + bend * Math.cos(a)
    point.y = 12000 + bend * Math.sin(a)
  })
  Object.assign(giant, giant.path.at(-1))
  w.kill(giant, '', hunter)
  const grid = w.foodAt(4)
  const drops = [...grid.drops]
  const share = Math.ceil(giant.path.length / 3)
  assert.equal(hunter.score, 9400 + share)
  assert.equal(drops.reduce((sum, f) => sum + f.value, 0), share * 2)
  assert.ok(drops.length < share)
  for (const f of drops) {
    assert.ok(f.size > 25)
    assert.ok(Math.abs(Math.hypot(f.x - 12000, f.y - 12000) - bend) < giant.radius)
  }
  const ball = drops[0]
  const eater = new Snake(0, 0, 0, 0, 2400, 50)
  // Use the largest ball and a smaller head to exercise edge contact.
  const largest = drops.find((f) => f.size === grid.maxDropSize)
  eater.x = largest.x + Math.max(eater.pickupRadius, eater.radius + largest.size) - 0.1
  eater.y = largest.y
  w.eat(eater)
  assert.ok(!grid.drops.has(largest))
  assert.ok(grid.drops.has(ball))
})

test('arena starts with 18 rival slots, half as many scattered pellets and the opening lane', () => {
  const w = new World()
  assert.equal(w.snakes.length - 1 + w.respawns.length, 18)
  const items = w.food.near(w.player, SIZE)
  assert.equal(items.filter((f) => f.power).length, 361)
  const pellets = items.filter((f) => !f.power)
  assert.equal(pellets.length, 21606)
  assert.equal(pellets.reduce((sum, f) => sum + f.value, 0), 43206)
})

test('boosted meals and bites raise score and peak without charging Second Chance', () => {
  const w = empty()
  const p = w.player
  p.score = 98
  p.boost = true
  p.activate('double')
  w.food.add({ x: p.x, y: p.y, value: 3, expires: 10 })
  w.eat(p)
  assert.equal(p.score, 104)
  w.kill(new Snake(400, 400, 0, 1), '', p)
  assert.ok(p.score > 104)
  assert.equal(p.peak, p.score)
  assert.equal(p.bonusProgress, 98)
  p.boost = false
  w.step()
  assert.equal(p.bonusProgress, 98)
  p.x = 1
  w.step()
  assert.equal(w.revive(), false)
})

test('Second Chance requires 100 points and a death, and can only be spent once', () => {
  const early = empty()
  early.player.score = 99
  early.player.x = 1
  early.step()
  assert.equal(early.revive(), false)

  const w = empty(),
    p = w.player
  p.style = 2
  p.score = 100
  assert.equal(w.hasContinue, true)
  assert.equal(w.revive(), false)
  const rivalDrop = { x: 200, y: 400, value: 3, color: 1, expires: 36 }
  w.food.add(rivalDrop)
  p.activate('double')
  p.x = 1
  w.step()
  assert.ok(w.food.drops.size > 1)
  const time = w.time
  assert.ok(w.revive())
  assert.equal(w.time, time)
  assert.deepEqual([...w.food.drops], [rivalDrop])
  assert.equal(w.snakes[0], w.player)
  assert.equal(w.player.score, 100)
  assert.equal(w.player.style, 2)
  assert.equal(w.player.color, p.color)
  assert.equal(w.player.path.length, p.path.length)
  assert.equal(w.player.growthMultiplier, 1)
  assert.equal(w.player.effects.ghost, 3)
  assert.equal(w.hasContinue, false)
  w.player.score = 2000
  w.player.y = arenaFor(w.player.layer).min + 1
  w.step()
  assert.equal(w.player.dead, true)
  assert.equal(w.revive(), false)
})

test('a giant continues inside the field, including its tail, with temporary protection', () => {
  const w = empty()
  const { min, max } = arenaFor(4)
  const s = new Snake(min + 1, min + 1, Math.PI, 4, 5000)
  w.snakes[0] = w.player = s
  w.step()
  assert.ok(w.revive())
  const p = w.player
  assert.ok(p.path.every((pt) => Math.min(pt.x - min, pt.y - min, max - pt.x, max - pt.y) > p.radius))
  for (let i = 0; i < 360; i++) w.step()
  assert.equal(p.dead, false)
  assert.equal(p.effects.ghost, 0)
})

test('Ghost Drain requires boost and steals once per rival across stacked Ghost time', () => {
  const w = empty(),
    p = w.player
  const rival = new Snake(p.x, p.y + 110, Math.PI / 2, 1, 120)
  w.snakes.push(rival)
  p.activate('ghost')
  w.step()
  assert.equal(rival.score, 120)
  assert.ok(p.canDrain(rival))
  const before = rival.path.length
  p.boost = true
  w.step()
  assert.equal(p.score, 24)
  assert.equal(rival.score, 96)
  assert.ok(rival.path.length < before)
  assert.equal(rival.dead, false)
  assert.equal(w.food.drops.size, 0)
  assert.equal(p.canDrain(rival), false)
  p.activate('ghost')
  w.step()
  assert.equal(p.score, 24)
  assert.equal(w.events.filter((e) => e.type === 'drain').length, 1)
  p.effects.ghost = STEP
  p.move(STEP)
  assert.equal(p.canDrain(rival), false)
  p.activate('ghost')
  assert.ok(p.canDrain(rival))
})

test('boosting through several targets respects immunity, score floor and growth', () => {
  const w = empty(),
    p = w.player
  // The trails cross the ghost at different angles, with all heads clear.
  const targets = [1, 140, 25, 0].map((score, i) => {
    const angle = (i * Math.PI) / 4
    const distance = i === 1 ? 320 : 125
    const target = new Snake(
      p.x + Math.cos(angle) * distance,
      p.y + Math.sin(angle) * distance,
      angle,
      2,
      score,
    )
    target.think = 1
    return target
  })
  targets[2].activate('ghost')
  w.snakes.push(...targets)
  p.activate('ghost')
  p.activate('double')
  p.boost = true
  w.step()
  assert.equal(p.score, 58)
  assert.equal(p.bonusProgress, 0)
  assert.equal(w.hasContinue, false)
  assert.deepEqual(
    targets.map((s) => s.score),
    [0, 112, 25, 0],
  )
  assert.equal(p.drained.size, 2)
})

test('a rival stealing points cannot revoke a banked heart or erase a peak score', () => {
  const w = empty(),
    p = w.player
  p.score = 105
  const rival = new Snake(p.x, p.y, Math.PI, 2)
  rival.think = 1
  rival.activate('ghost')
  rival.boost = true
  w.snakes.push(rival)
  w.step()
  assert.equal(p.score, 84)
  assert.equal(p.peak, 105)
  assert.ok(w.hasContinue)
  p.x = 1
  w.step()
  assert.ok(w.revive())
  assert.equal(w.player.peak, 105)
  assert.equal(w.player.score, 84)
})

test('long trail skips match an exhaustive collision check, including taper and AI padding', () => {
  const body = new Snake(12000, 12000, 0, 2, 1800)
  const probe = new Snake(0, 0, 0, 1, 600)
  for (let i = 0; i < 800; i++) {
    body.target += 0.015
    body.move(STEP)
  }
  let hits = 0,
    misses = 0
  for (const padding of [0, 22, 110]) {
    for (let i = 0; i < body.path.length; i += 13) {
      const point = { x: body.path[i].x, y: body.path[i].y + (i % 211) }
      const inside = (p, fraction) =>
        Math.hypot(point.x - p.x, point.y - p.y) < probe.radius + body.radius * fraction - 2 + padding
      const expected = inside(body, 1) || body.path.some((p, j) => inside(p, body.thicknessAt(j)))
      assert.equal(probe.hits(body, point, padding), expected)
      if (expected) hits++
      else misses++
    }
  }
  assert.ok(hits > 0 && misses > 0)
})

test('cached food tiles refresh on movement, pickup, new drops and expiry', () => {
  const f = { x: 760, y: 130, value: 1 }
  const food = new FoodGrid([f])
  const tile = food.tile(0, 0)
  assert.deepEqual(tile, [f])
  assert.equal(food.tile(0, 0), tile)
  food.pull(f, { x: 800, y: 130 }, 0.5)
  assert.notEqual(food.tile(0, 0), tile)
  assert.deepEqual(food.tile(1, 0), [])
  food.pull(f, { x: 820, y: 130 }, 0.5)
  assert.deepEqual(food.tile(0, 0), [])
  assert.deepEqual(food.tile(1, 0), [f])
  food.remove(f)
  assert.deepEqual(food.tile(1, 0), [])
  const drop = { ...f, expires: 2 }
  food.add(drop)
  assert.deepEqual(food.tile(1, 0), [drop])
  food.expire(2)
  assert.deepEqual(food.tile(1, 0), [])
})

test('size selects a layer on growth and on shrink, even beyond the first four dives', () => {
  const p = empty().player
  for (const [layer, score] of [
    [2, 150],
    [3, 600],
    [4, 2400],
    [5, 9600],
    [6, 38400],
  ]) {
    assert.equal(layerStart(layer), score)
    p.score = score
    assert.equal(p.layer, layer)
    p.score--
    assert.equal(p.layer, layer - 1)
  }
})

test('overlapping snakes on different layers cannot collide, hunt, drain or claim the same crown', () => {
  const w = empty(),
    p = w.player
  p.score = 1
  const deep = new Snake(p.x, p.y, 0, 1, 500)
  deep.think = 2
  w.snakes.push(deep)
  assert.equal(w.leader, p)
  assert.ok(!deep.canEat(p) && !deep.hits(p) && !p.hits(deep))
  w.step()
  assert.ok(!deep.dead && !p.dead)
  for (const [a, b] of [
    [p, deep],
    [deep, p],
  ]) {
    a.activate('ghost')
    a.boost = true
    assert.equal(a.canDrain(b), false)
    w.step()
    a.effects.ghost = 0
  }
  assert.equal(deep.score, 500)
  assert.equal(p.score, 1)
  w.time = 10
  deep.angle = Math.PI / 2
  w.steer(deep)
  assert.equal(deep.target, deep.angle)
})

test('arrival protection ends and an overlapping same-layer rival becomes solid', () => {
  const w = empty(),
    p = w.player
  p.score = 149
  const deep = new Snake(p.x, p.y, p.angle, 1, 151)
  deep.think = 5
  w.snakes.push(deep)
  w.food.add({ x: p.x, y: p.y, value: 1, expires: 20 })
  w.step()
  assert.equal(p.layer, 2)
  assert.equal(w.leader, deep)
  assert.equal(p.layerGrace, LAYER_GRACE)
  assert.equal(p.hits(deep), false)
  for (let i = 0; i < Math.round(LAYER_GRACE / STEP) - 1; i++) w.step()
  assert.ok(!p.dead && p.layerGrace > 0)
  assert.ok(Math.hypot(p.x - deep.x, p.y - deep.y) > p.radius + deep.radius)
  // The landing separated them. Re-enter the player's path as grace ends.
  const returning = new Snake(p.x, p.y, p.angle, 1, 151)
  returning.think = 5
  w.snakes[1] = returning
  assert.equal(p.hits(returning), false)
  w.step()
  w.step()
  assert.ok(p.dead)
})

test('a dive pushes crossing bodies apart only on the destination layer', () => {
  const w = empty()
  const x = SIZE / 2, y = x
  const p = w.player = new Snake(x, y, 0, 0, 149)
  const above = new Snake(x, y - 95, 0, 1, 100)
  const below = new Snake(x, y + 95, 0, 2, 620)
  const near = new Snake(x, y - 95, 0, 3, 180)
  const crossing = new Snake(x + 550, y + 95, 0, 4, 180)
  const far = new Snake(x, y + 650, 0, 5, 180)
  w.snakes = [p, above, below, near, crossing, far]
  for (const s of w.snakes) s.think = 5
  w.food.add({ x, y, value: 1, expires: 20 })
  for (let i = 0; i < 30; i++) w.step()
  assert.equal(w.waves.length, 0)
  for (let i = 0; i < 32; i++) w.step()
  assert.equal(w.waves.length, 1)
  assert.equal(w.waves[0].layer, 2)
  const midway = near.y
  assert.ok(midway < y - 95)
  for (let i = 0; i < 55; i++) w.step()
  assert.ok(near.y < midway && near.y < y - 180)
  assert.ok(crossing.y > y + 180)
  assert.equal(p.y, y)
  assert.equal(above.y, y - 95)
  assert.equal(below.y, y + 95)
  assert.equal(far.y, y + 650)
  assert.equal(w.waves.length, 0)
  assert.equal(near.push, null)
  assert.ok(near.path.every(pt => pt.y === near.y && pt.y >= near.minY && pt.y <= near.maxY))
})

test('a wave near a border stops short of pushing a snake out of play', () => {
  const w = empty()
  const p = w.player = new Snake(SIZE / 2, 165, 0, 0, 149)
  const rival = new Snake(p.x, 70, 0, 1, 155)
  rival.think = 5
  w.snakes = [p, rival]
  p.changeScore(1)
  for (let i = 0; i < 110; i++) w.step()
  assert.ok(!rival.dead && rival.y < 70 && rival.y > rival.radius)
  assert.equal(rival.push, null)
})

test('a rival landing moves the player and a layer change interrupts the push', () => {
  const w = empty()
  const x = SIZE / 2, y = x
  const p = w.player = new Snake(x, y, 0, 0, 160)
  const rival = new Snake(x, y + 90, 0, 1, 149)
  rival.think = 5
  w.snakes = [p, rival]
  w.foodAt(1).add({ x, y: rival.y, value: 1, expires: 20 })
  for (let i = 0; i < 68; i++) w.step()
  assert.equal(rival.layer, 2)
  assert.ok(p.y < y && p.push)
  const before = p.y
  p.changeScore(-20)
  assert.equal(p.layer, 1)
  for (let i = 0; i < 52; i++) w.step()
  assert.equal(p.y, before)
  assert.equal(w.waves.length, 0)
})

test('drain has a 50 point cap and can move a snake back up without granting another hit', () => {
  const w = empty(),
    p = w.player
  p.score = 155
  const hunter = new Snake(p.x, p.y, p.angle, 1, 250)
  const victim = new Snake(p.x, p.y, p.angle, 2, 510)
  w.snakes.push(hunter, victim)
  hunter.activate('ghost')
  hunter.boost = true
  w.drain(hunter)
  assert.equal(victim.score, 460)
  assert.equal(hunter.score, 331)
  assert.equal(p.score, 124)
  assert.equal(p.layer, 1)
  assert.equal(p.peak, 155)
  assert.equal(w.leader, p)
  assert.equal(hunter.canDrain(p), false)
  assert.ok(w.hasContinue)
})

test('food, magnet, power-ups and remains are isolated even at identical coordinates', () => {
  const w = empty(),
    p = w.player
  const deep = new Snake(p.x, p.y, p.angle, 1, 180)
  const lower = w.foodAt(2)
  const pellet = { x: p.x + 105, y: p.y, value: 1, expires: 30 }
  lower.add(pellet)
  lower.add({ x: p.x, y: p.y, power: 'double', expires: 30 })
  w.food.add({ x: p.x, y: p.y, value: 1, expires: 30 })
  p.activate('magnet')
  w.eat(p)
  assert.equal(p.score, 1)
  assert.equal(pellet.x, p.x + 105)
  assert.equal(p.growthMultiplier, 1)
  w.eat(deep)
  assert.equal(deep.growthMultiplier, 2)
  w.kill(deep, '')
  assert.equal(w.food.drops.size, 0)
  assert.ok(lower.drops.size > 1)
  w.time = 36.999
  w.step()
  assert.equal(lower.drops.size, 0)
})

test('deep layers populate food once and keep it across tile and proximity queries', () => {
  const w = new World()
  const grid = w.foodAt(3)
  const tile = grid.tile(1, 1)
  const pellet = tile[0]
  assert.ok(grid.near(pellet, 1).includes(pellet))
  grid.remove(pellet)
  assert.equal(grid.tile(1, 1).length, tile.length - 1)
  assert.ok(!grid.near(pellet, 1).includes(pellet))
})

test('food populates beyond both old walls without aliasing distant grid cells', () => {
  const w = new World()
  const grid = w.foodAt(6)
  assert.ok(grid.tile(-30, 0).some(f => f.x < 0))
  assert.ok(grid.tile(50, -1).some(f => f.x > SIZE))
  const { min, max } = arenaFor(6)
  assert.deepEqual(grid.tile(Math.floor(min / TILE) - 1, 0), [])
  assert.deepEqual(grid.tile(Math.ceil(max / TILE), 0), [])

  // Layer 8 is wide enough for two cells 1,000 columns apart on adjacent rows.
  const a = { x: -100000, y: 0 }, b = { x: 100000, y: -200 }
  const wide = new FoodGrid([a, b])
  assert.deepEqual(wide.tile(-125, 0), [a])
  assert.deepEqual(wide.tile(125, -1), [b])
})

test('deeper fields thin out while preserving points, including after a pickup', () => {
  const w = new World()
  for (const [layer, value] of [[2, 2], [3, 4], [4, 8], [5, 16], [6, 32], [7, 64], [8, 64]]) {
    const grid = w.foodAt(layer)
    const pellets = grid.tile(1, 1).filter((f) => !f.power)
    const expected = (43200 / value) * (TILE / (SIZE - 76)) ** 2
    assert.ok(Math.abs(pellets.length - expected) < 1)
    assert.ok(pellets.every((f) => f.value === value))
  }

  const p = w.player
  p.score = layerStart(5)
  w.snakes = [p]
  w.food = new FoodGrid([{ x: p.x, y: p.y, value: 16 }])
  w.step()
  assert.equal(p.score, layerStart(5) + 16)
  assert.deepEqual(w.food.near(p, 1000).map((f) => f.value), [16])
})

test('bounds contain the moving head and trail through boosted turns and tail trims', () => {
  const s = new Snake(SIZE / 2, SIZE / 2, 0, 0, 3041)
  const originalTail = s.path[0]
  s.boost = true
  for (let i = 0; i < 360; i++) {
    s.target += 0.044
    s.move(STEP, true)
    const inside = (p) => p.x >= s.minX && p.x <= s.maxX && p.y >= s.minY && p.y <= s.maxY
    assert.ok(inside(s) && s.path.every(inside))
  }
  assert.ok(s.minX > originalTail.x)
})

test('background foraging is staggered while active pickups still happen every tick', () => {
  const w = empty()
  w.player.score = 3041
  const rival = new Snake(9000, 9000, 0, 1, 8352, 120)
  const below = new Snake(9000, 9000, 0, 2, 11000, 120)
  w.snakes.push(rival, below)
  const counts = new Map()
  w.eat = (s) => counts.set(s, (counts.get(s) || 0) + 1)
  for (let tick = 0; tick < 120; tick++) w.step()
  assert.equal(counts.get(w.player), 120)
  assert.equal(counts.get(rival), 120)
  assert.equal(counts.get(below), 20)
})

test('a Magnet on another layer pulls as far per second while its searches are staggered', () => {
  const w = empty()
  w.player.score = 3041
  const below = new Snake(9000, 9000, 0, 2, 11000, 120)
  below.think = 1
  below.activate('magnet')
  w.snakes.push(below)
  const pellet = { x: below.x + below.pickupRadius + 120, y: below.y, value: 1, expires: 10 }
  const start = pellet.x
  w.foodAt(below.layer).add(pellet)
  for (let tick = 0; tick < 6; tick++) w.step()
  assert.notEqual(below.layer, w.player.layer)
  assert.ok(Math.abs(start - pellet.x - 6 * STEP * 450) < 1e-9)
})

test('spawning and recycling follow the simulated zoom, not a renderer', () => {
  const w = empty(),
    p = w.player
  assert.equal(w.viewRadius, VIEW_RADIUS + 200)
  p.viewZoom = 0.4
  const radius = w.viewRadius
  assert.equal(radius, VIEW_RADIUS / 0.4 + 200)
  for (let i = 0; i < 12; i++) w.spawn()
  assert.ok(w.snakes.length > 6)
  for (const s of w.snakes.slice(1)) assert.ok(Math.hypot(s.x - p.x, s.y - p.y) >= radius)
  // Farther than the old fixed cutoff, but within two zoomed-out views.
  const distant = new Snake(p.x + 4000, p.y, 0, 3)
  distant.think = 1
  w.snakes = [p, distant]
  w.time = 0.999
  w.step()
  assert.ok(w.snakes.includes(distant))
})

test('giant rivals spawn beyond the view in the expanded part of Layer 7', () => {
  let seed = 7
  const random = Math.random
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  try {
    const w = empty(),
      p = w.player
    p.score = 200000
    assert.equal(p.layer, 7)
    p.translate(40000, -40000)
    assert.ok(w.viewRadius < arenaFor(p.layer).size / 2)
    for (let i = 0; i < 12; i++) w.spawn()
    assert.ok(w.snakes.length > 8)
    for (const rival of w.snakes.slice(1)) {
      const { min, max } = arenaFor(rival.layer)
      assert.ok(Math.hypot(rival.x - p.x, rival.y - p.y) >= w.viewRadius * 1.4)
      assert.ok(rival.x < max - rival.radius && rival.y > min + rival.radius)
    }
  } finally {
    Math.random = random
  }
})

test('Layer 5 keeps player pickups immediate and spreads giant searches over four ticks', () => {
  const w = empty()
  const p = w.player
  p.score = 22574
  const giant = new Snake(8000, 8000, 0, 2, 35987, 200)
  giant.think = 1
  giant.activate('magnet')
  giant.activate('magnet')
  giant.activate('magnet')
  w.snakes.push(giant)
  const pellet = { x: giant.x + 700, y: giant.y, value: 1, expires: 10 }
  w.food.add(pellet)
  for (let tick = 1; tick <= 4; tick++) {
    w.food.add({ x: p.x, y: p.y, value: 1, expires: 10 })
    w.step()
    assert.equal(p.score, 22574 + tick)
  }
  assert.equal(pellet.x, 8700 - STEP * 4 * 450 * 2.25)
  assert.equal(w.food.drops.size, 1)
})

test('Layer 4 recycles surplus giants and keeps the closest visible rival below', () => {
  const w = empty()
  const p = w.player
  p.score = 3041
  const near = new Snake(p.x, p.y, 0, 1, layerStart(6), 120)
  const far = new Snake(p.x + 2000, p.y, 0, 2, layerStart(6), 120)
  w.snakes.push(near, far)
  w.time = 1 - STEP / 2
  w.step()
  assert.deepEqual(w.snakes, [p, near])
  assert.equal(w.respawns.length, 1)
  near.score = layerStart(7) - 1
  w.foodAt(6).add({ x: near.x, y: near.y, value: 1, expires: 20 })
  for (let i = 0; i < 6; i++) w.step()
  assert.equal(near.layer, 7)
  assert.ok(!w.fields.has(7))
  assert.ok(!w.snakes.includes(near))
  p.changeScore(layerStart(8))
  w.step()
  assert.equal(p.layer, 8)
  assert.ok(w.snakes.includes(p))
})
