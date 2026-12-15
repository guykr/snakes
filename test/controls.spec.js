import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  // Observe simulation state without a debug interface in the shipped game.
  await page.evaluate(async () => {
    const { World } = await import('/src/world.js')
    const step = World.prototype.step
    World.prototype.step = function () {
      window.round = this
      step.call(this)
    }
  })
})

async function player(page) {
  return page.evaluate(() => {
    const { angle, target, boost, speed, color } = window.round.player
    return { angle, target, boost, speed, color }
  })
}

test('all arrows steer, including diagonal input, then mouse takes over', async ({ page }) => {
  await page.getByRole('button', { name: 'Mango' }).click()
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  expect((await player(page)).color).toBe(2)
  const { keyboard } = page
  await keyboard.down('ArrowRight')
  await keyboard.down('ArrowDown')
  await expect.poll(async () => (await player(page)).target).toBeCloseTo(Math.PI / 4)
  await keyboard.up('ArrowRight')
  await expect.poll(async () => (await player(page)).angle).toBeCloseTo(Math.PI / 2)
  await keyboard.up('ArrowDown')
  await keyboard.down('ArrowLeft')
  await expect.poll(async () => (await player(page)).angle).toBeCloseTo(Math.PI)
  await keyboard.up('ArrowLeft')
  await keyboard.down('ArrowUp')
  await expect.poll(async () => (await player(page)).target).toBeCloseTo(-Math.PI / 2)
  await keyboard.up('ArrowUp')
  await page.mouse.move(1080, 360)
  await expect.poll(async () => (await player(page)).target).toBeCloseTo(0)
  await keyboard.down('Space')
  await expect.poll(async () => (await player(page)).speed).toBeGreaterThan(290)
  await keyboard.up('Space')
  await expect.poll(async () => (await player(page)).speed).toBeLessThan(170)
  await keyboard.press('Escape')
  await expect(page.locator('#title')).toHaveText('Paused')
  await page.locator('#again').click()
  await expect(page.locator('#finish')).toBeHidden()
})

test('border ends play, high score survives reload and a new round resets', async ({ page }) => {
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.round?.player.score > 0)
  await page.evaluate(() => (window.round.player.x = 1))
  await expect(page.locator('#reason')).toHaveText('You hit the border')
  const score = await page.locator('#score').textContent()
  // Read during the restart click, before the first tick can award a nearby pellet.
  const resetScore = await page.locator('#again').evaluate((button) => {
    button.click()
    return document.getElementById('score').textContent
  })
  expect(resetScore).toBe('0')
  await page.reload()
  await expect(page.locator('#best')).toHaveText(score)
})

test.describe('touch', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  })
  test('drag, boost, release, and pause', async ({ page }) => {
    await page.locator('#start').tap()
    await page.waitForFunction(() => window.round)
    const session = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints })
    const first = { x: 90, y: 640, id: 1 }
    const second = { x: 290, y: 620, id: 2 }
    await touch('touchStart', first)
    first.y -= 65
    await touch('touchMove', first)
    await expect.poll(async () => (await player(page)).target).toBeCloseTo(-Math.PI / 2)
    await touch('touchStart', first, second)
    await expect.poll(async () => (await player(page)).boost).toBe(true)
    await touch('touchEnd', second)
    await expect.poll(async () => (await player(page)).boost).toBe(false)
    await touch('touchEnd')
    await expect(page.locator('#stick')).toBeHidden()
    await page.locator('#pause').tap()
    await page.locator('#home').tap()
    await expect(page.locator('#start')).toBeVisible()
  })
})

test('selecting a head persists, and the crown and score follow a successful bite', async ({ page }) => {
  await page.locator('#next').click()
  await expect(page.locator('#style')).toHaveText('Classic')
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  await expect(page.locator('#leaderName')).toHaveText('Nova')
  await page.evaluate(() => {
    const w = window.round,
      p = w.player
    p.score = 120
    const rival = new p.constructor(p.x, p.y + 120, Math.PI / 2, 3)
    rival.name = 'Pip'
    w.snakes = [p, rival]
  })
  await expect(page.locator('#effects')).toContainText('Ate Pip')
  await expect(page.locator('#leaderName')).toHaveText('You')
  expect(await page.evaluate(() => window.round.player.style)).toBe(1)
  expect(Number(await page.locator('#score').textContent())).toBeGreaterThan(120)
  await page.reload()
  await expect(page.locator('#style')).toHaveText('Classic')
})

test('repeat pickups display combined strength and remaining time', async ({ page }) => {
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  await page.evaluate(() => {
    const w = window.round
    const { x, y } = w.player
    w.food = new w.food.constructor()
    for (const power of ['magnet', 'double', 'ghost', 'magnet', 'double', 'ghost']) {
      w.food.add({ x, y, power })
    }
  })
  const effects = page.locator('#effects')
  await expect(effects).toContainText('Magnet 1.5× · 18s')
  await expect(effects).toContainText('Growth 4× · 20s')
  await expect(effects).toContainText('Ghost · 12s')
})

test('boost freezes the heart meter until new points are earned at normal speed', async ({ page }) => {
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  await page.evaluate(() => {
    const w = window.round
    w.snakes = [w.player]
    w.food = new w.food.constructor()
    w.player.score = 99
  })
  const feed = (value) =>
    page.evaluate((value) => {
      const w = window.round
      const { x, y } = w.player
      w.food.add({ x, y, value, color: 1, expires: 10 })
    }, value)
  const label = page.locator('#bonusLabel')
  await page.keyboard.down('Space')
  await expect(label).toHaveText('Meter paused · 99/100')
  await feed(3)
  await expect(page.locator('#score')).toHaveText('102')
  await expect(page.locator('#meter')).toHaveJSProperty('value', 99)
  await page.keyboard.up('Space')
  await expect(label).toHaveText('Second Chance · 99/100')
  await feed(1)
  await expect(label).toHaveText('Second Chance ready')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => window.round.player.boost)
  await expect(label).toHaveText('Second Chance ready')
})

test('earn a heart, continue once in the same arena, then start fresh', async ({ page }) => {
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  await page.evaluate(() => {
    const w = window.round
    const p = w.player
    w.snakes = [p]
    p.score = 99
    w.food = new w.food.constructor([{ x: p.x, y: p.y, color: 2, value: 1, expires: 10 }])
  })
  await expect(page.locator('#bonusLabel')).toHaveText('Second Chance ready')
  await page.evaluate(() => (window.round.player.x = 1))
  await expect(page.locator('#title')).toHaveText('Second Chance')
  // Escape must not throw the Second Chance away, even when repeated.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.locator('#finish')).toHaveJSProperty('open', true)
  await expect(page.locator('#title')).toHaveText('Second Chance')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.locator('#score')).toHaveText('100')
  await expect(page.locator('#bonus')).toBeHidden()
  await expect(page.locator('#effects')).toContainText('Ghost')
  await page.evaluate(() => (window.round.player.x = 1))
  await expect(page.locator('#title')).toHaveText('Game over')
  await expect(page.locator('#continue')).toBeHidden()
  await page.locator('#again').click()
  await expect(page.locator('#bonus')).toBeVisible()
  await expect(page.locator('#meter')).toHaveJSProperty('max', 100)
})

test('Ghost highlights targets and Space drains them without killing them', async ({ page }) => {
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  await page.evaluate(() => {
    const w = window.round,
      p = w.player
    p.angle = p.target = 0
    p.score = 10
    const rival = new p.constructor(p.x + 180, p.y + 100, Math.PI / 2, 3, 100)
    rival.think = 4
    rival.name = 'Nova'
    w.snakes = [p, rival]
    w.food = new w.food.constructor([{ x: p.x, y: p.y, power: 'ghost', expires: 60 }])
  })
  await expect(page.locator('#effects')).toContainText('Boost to steal')
  await page.keyboard.down('Space')
  await expect(page.locator('#effects')).toContainText('Drained Nova +20')
  await expect(page.locator('#score')).toHaveText('30')
  await expect(page.locator('#leaderScore')).toHaveText('80')
  await page.keyboard.up('Space')
  expect(await page.evaluate(() => window.round.snakes.length)).toBe(2)
})

test('boost audio follows release, mute, pause and death without layering loops', async ({ page }) => {
  await page.evaluate(() => {
    // Count live loops while allowing real Web Audio playback and scheduled stops.
    window.loops = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop) {
        window.loops++
        this.onended = () => window.loops--
      }
      return start.apply(this, args)
    }
  })
  const loops = () => page.evaluate(() => window.loops)
  await page.locator('#start').click()
  await page.keyboard.down('Space')
  await expect.poll(loops).toBe(1)
  await page.keyboard.up('Space')
  await expect.poll(loops).toBe(0)
  await page.keyboard.down('Space')
  await expect.poll(loops).toBe(1)
  await page.locator('#sound').click()
  await expect.poll(loops).toBe(0)
  await page.locator('#sound').click()
  await expect.poll(loops).toBe(1)
  await page.keyboard.press('Escape')
  await expect.poll(loops).toBe(0)
  await page.keyboard.up('Space')
  await page.locator('#again').click()
  await page.keyboard.down('Space')
  await expect.poll(loops).toBe(1)
  await page.evaluate(() => (window.round.player.x = 1))
  await expect.poll(loops).toBe(0)
})

test('diving switches the layer indicator and crown while keeping the run', async ({ page }) => {
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  await page.evaluate(() => {
    const w = window.round
    // Start the one-point dive without any random opening power-ups.
    const { x, y, color, name } = w.player
    const p = new w.player.constructor(x, y, 0, color, 149)
    p.name = name
    w.player = p
    const lower = new p.constructor(p.x, p.y, Math.PI / 2, 2, 200)
    lower.name = 'Flash'
    lower.think = 5
    w.snakes = [p, lower]
    w.food = new w.food.constructor()
    w.fields.set(2, new w.food.constructor())
  })
  await expect(page.locator('#layer')).toHaveText('Layer 1')
  await expect(page.locator('#nextLayer')).toHaveText('↓ at 150')
  await expect(page.locator('#leaderName')).toHaveText('You')
  await page.evaluate(() => {
    const w = window.round
    const { x, y } = w.player
    w.food.add({ x, y, value: 1, color: 1, expires: 20 })
  })
  await expect(page.locator('#layer')).toHaveText('Layer 2')
  await expect(page.locator('#nextLayer')).toHaveText('↓ at 600')
  await expect(page.locator('#leaderName')).toHaveText('Flash')
  await expect(page.locator('#score')).toHaveText('150')
  await expect(page.locator('#bonusLabel')).toHaveText('Second Chance ready')
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(() => window.round.player.angle < -0.5)
  expect(await page.evaluate(() => window.round.player.layerGrace)).toBeGreaterThan(0)
  await page.keyboard.up('ArrowUp')
  await expect(page.locator('#depth')).not.toHaveClass(/entering/)
  await expect(page.locator('#finish')).toBeHidden()
})

test.describe('phone rendering', () => {
  test.use({ viewport: { width: 360, height: 658 }, deviceScaleFactor: 2 })

  test('depth shades blend during the dive and restore on ascent', async ({ page }) => {
    const colors = await page.evaluate(async () => {
      const { Renderer } = await import('/src/render.js')
      const r = new Renderer(document.createElement('canvas'))
      const sample = (layer, opacity = 0) => {
        r.background(0, 0, 1, layer, opacity ? { from: layer - 1, opacity } : null)
        return Array.from(r.c.getImageData(360, 658, 1, 1).data)
      }
      const opening = sample(1)
      const start = sample(2, 1)
      const middle = sample(2, 0.5)
      const depths = Array.from({ length: 8 }, (_, i) => sample(i + 2))
      return { opening, start, middle, depths, restored: sample(1) }
    })
    expect(colors.start).toEqual(colors.opening)
    expect(colors.restored).toEqual(colors.opening)
    expect(new Set([colors.opening, ...colors.depths].map(String)).size).toBe(9)
    colors.middle.forEach((channel, i) => {
      const average = (colors.opening[i] + colors.depths[0][i]) / 2
      expect(Math.abs(channel - average)).toBeLessThanOrEqual(2)
    })
  })

  test('sustained slow frames reduce Layer 4 resolution without moving the camera', async ({ page }) => {
    const sizes = await page.evaluate(async () => {
      const { Renderer } = await import('/src/render.js')
      const { World, Snake } = await import('/src/world.js')
      const canvas = document.createElement('canvas')
      const r = new Renderer(canvas)
      const w = new World(1, false)
      const p = w.player
      p.score = 3041
      p.activate('ghost')
      w.snakes.push(new Snake(p.x + 350, p.y, 0, 2, 8352))
      w.snakes.push(new Snake(p.x, p.y, 0, 3, 11000))
      r.game(w, 1 / 60)
      const zoom = r.zoom
      r.adjustQuality(0.08)
      const initial = canvas.width
      for (let i = 0; i < 60; i++) r.adjustQuality(1 / 30)
      r.game(w, 1 / 30)
      return { initial, reduced: canvas.width, head: r.head, sameZoom: r.zoom === zoom }
    })
    expect(sizes).toEqual({ initial: 720, reduced: 360, head: { x: 180, y: 329 }, sameZoom: true })
  })

  test('zoomed-out food beyond the original walls follows Magnet, camera movement and pickup', async ({ page }) => {
    const samples = await page.evaluate(async () => {
      const { Renderer } = await import('/src/render.js')
      const { World } = await import('/src/world.js')
      const r = new Renderer(document.createElement('canvas'))
      for (let i = 0; i < 60; i++) r.adjustQuality(1 / 30)
      const w = new World(1, false)
      const p = w.player
      p.score = 22574
      p.translate(-15000, 15000)
      const f = { x: p.x + 600, y: p.y, color: 0, value: 1 }
      w.food.add(f)
      function draw(cameraX) {
        r.c.resetTransform()
        r.c.clearRect(0, 0, 360, 658)
        r.c.setTransform(0.1, 0, 0, 0.1, 180 - cameraX * 0.1, 329 - p.y * 0.1)
        r.drawFood(w, cameraX, p.y, 0.1, 0)
        const row = r.c.getImageData(0, 327, 360, 4).data
        let peak = 0, position = -1
        for (let i = 0; i < row.length; i += 4) {
          if (row[i + 1] > peak) {
            peak = row[i + 1]
            position = (i / 4) % 360
          }
        }
        return position
      }
      const start = draw(p.x)
      w.food.pull(f, p, 0.5)
      const moved = draw(p.x + 100)
      // Keep a random replacement pellet out of the sampled pixels.
      w.scatter = () => {}
      w.eat(p)
      return [start, moved, draw(p.x)]
    })
    expect(Math.abs(samples[0] - 240)).toBeLessThanOrEqual(2)
    expect(Math.abs(samples[1] - 200)).toBeLessThanOrEqual(2)
    expect(samples[2]).toBe(-1)
  })
})

test('boosting into a repeller starts a timed float and restores the depth indicator', async ({ page }) => {
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  await page.evaluate(() => {
    const w = window.round
    const o = w.obstaclesAt(2).items.find((o) => o.type === 'repeller' && o.x > 5000 && o.x < 15000)
    const p = new w.player.constructor(o.x - 320, o.y, 0, 0, 275)
    w.player = p
    w.snakes = [p]
    const Grid = w.food.constructor
    w.fields.set(1, new Grid())
    w.fields.set(2, new Grid())
  })
  await expect(page.locator('#layer')).toHaveText('Layer 2')
  await page.keyboard.down('Space')
  await expect(page.locator('#nextLayer')).toHaveText('↑ Float 5s')
  await page.keyboard.up('Space')
  await expect(page.locator('#layer')).toHaveText('Layer 1')
  await expect(page.locator('#score')).toHaveText('275')
  await page.evaluate(() => (window.round.player.floatLeft = 0.15))
  await expect(page.locator('#layer')).toHaveText('Layer 2')
  await expect(page.locator('#nextLayer')).toHaveText('↓ at 600')
  await expect(page.locator('#depth')).toHaveClass(/entering/)
  await expect(page.locator('#finish')).toBeHidden()
})

test('each power animates on the snake with game time and clears on expiry', async ({ page }) => {
  const sample = () =>
    page.evaluate(async () => {
      const { Snake } = await import('/src/world.js')
      const { powerEffects } = await import('/src/art.js')
      const c = document.createElement('canvas').getContext('2d')
      const empty = c.canvas.toDataURL()
      return ['magnet', 'double', 'ghost'].map((power) => {
        const p = new Snake(205, 75, 0, 0)
        p.activate(power)
        const draw = (t) => {
          c.clearRect(0, 0, 300, 150)
          powerEffects(c, p, t)
          return c.canvas.toDataURL()
        }
        const frame = draw(0.25)
        const paused = frame === draw(0.25)
        const moving = frame !== draw(0.44)
        p.effects[power] = 0
        return { visible: frame !== empty, paused, moving, cleared: draw(0.5) === empty }
      })
    })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  for (const effect of await sample()) {
    expect(effect).toEqual({ visible: true, paused: true, moving: true, cleared: true })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const effect of await sample()) expect(effect.visible).toBe(false)
})

test('expiring Ghost flickers independently and steadies after extension', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const samples = await page.evaluate(async () => {
    const { Snake } = await import('/src/world.js')
    const { powerEffects } = await import('/src/art.js')
    const p = new Snake(210, 75, 0, 0)
    p.activate('magnet')
    p.activate('ghost')
    const c = document.createElement('canvas').getContext('2d')
    const opacity = (x) => {
      const data = c.getImageData(x, 0, 65, 150).data
      let sum = 0
      for (let i = 3; i < data.length; i += 4) sum += data[i]
      return sum
    }
    // Freeze motion and sample the Ghost trails and Magnet sparks separately.
    const draw = () => {
      c.clearRect(0, 0, 300, 150)
      powerEffects(c, p, 0.25)
      return { trails: opacity(30), sparks: opacity(235) }
    }
    const steady = draw()
    p.effects.ghost = 2.75
    const dim = draw()
    p.effects.ghost = 2.5
    const bright = draw()
    p.effects.ghost = 1.75
    p.activate('ghost')
    return { steady, dim, bright, extended: draw() }
  })
  expect(samples.steady.sparks).toBeGreaterThan(0)
  expect(samples.dim.sparks).toEqual(samples.steady.sparks)
  expect(samples.dim.trails).toBeLessThan(samples.steady.trails / 2)
  expect(samples.bright).toEqual(samples.steady)
  expect(samples.extended).toEqual(samples.steady)
})

test('death replay keeps the impact clear and names the hunter only in reduced motion', async ({ page }) => {
  const recap = async (reducedMotion) => {
    await page.emulateMedia({ reducedMotion })
    await page.goto('/')
    await page.evaluate(async () => {
      const { World } = await import('/src/world.js')
      const { Renderer } = await import('/src/render.js')
      const step = World.prototype.step
      World.prototype.step = function () {
        window.round = this
        step.call(this)
      }
      window.recapLabels = []
      const drawRecap = Renderer.prototype.drawRecap
      Renderer.prototype.drawRecap = function (recap, ...rest) {
        window.recapLabels.push(recap.name)
        return drawRecap.call(this, recap, ...rest)
      }
      // Record each recap frame's presentation time and where the head lands.
      window.frames = []
      const game = Renderer.prototype.game
      Renderer.prototype.game = function (world, dt, shot) {
        game.call(this, world, dt, shot)
        if (this.recap && !shot?.holding && !shot?.rewinding) {
          window.frames.push({ dt, now: performance.now(), head: { ...this.head }, shotTime: shot?.time })
        }
        window.recap = this.recap
      }
      // Track how far the food reveal runs ahead of the frozen world clock.
      window.reveals = []
      const drawFood = Renderer.prototype.drawFood
      Renderer.prototype.drawFood = function (food, x, y, z, t, populate) {
        if (this.recap && t >= window.round.time) window.reveals.push(t - window.round.time)
        return drawFood.call(this, food, x, y, z, t, populate)
      }
    })
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.round?.time >= 1.25)
    await page.evaluate(() => {
      const w = window.round,
        p = w.player
      // Skip the opening grace and send a giant across the middle of the body.
      p.biteGrace = 0
      const mid = p.path[p.path.length >> 1]
      const giant = new p.constructor(mid.x, mid.y, p.angle + Math.PI / 2, 1, 110)
      giant.name = 'Nova'
      w.snakes = [p, giant]
    })
    await expect(page.locator('#reason')).toHaveText('Nova ate you')
    return page.evaluate(() => {
      const f = window.frames
      const end = f.find(frame => frame.shotTime >= window.round.time) ?? f.at(-1)
      const real = (end.now - f[0].now) / 1000
      const shown = window.recap.still
        ? f.slice(1).reduce((sum, frame) => sum + frame.dt, 0)
        : end.shotTime - f[0].shotTime
      const moved = (frame) => Math.hypot(frame.head.x - f[0].head.x, frame.head.y - f[0].head.y)
      return {
        labels: [...new Set(window.recapLabels)],
        name: window.recap.name,
        killer: window.recap.killer.name,
        still: window.recap.still,
        real,
        pace: shown / real,
        glide: moved(f.at(-1)) - moved(f[1]),
        revealSteady: window.reveals.every((r, i) => !i || r >= window.reveals[i - 1]),
        revealEnd: window.reveals.at(-1),
      }
    })
  }
  const motion = await recap('no-preference')
  expect(motion).toMatchObject({ name: 'Nova', killer: 'Nova', still: false })
  expect(motion.labels).toEqual([])
  expect(motion.real).toBeGreaterThan(1.4)
  expect(motion.pace).toBeGreaterThan(0.4)
  expect(motion.pace).toBeLessThan(0.7)
  expect(motion.glide).toBeGreaterThan(5)
  // The dropped trail stays revealed through the hold after the dissolve.
  expect(motion.revealSteady).toBe(true)
  expect(motion.revealEnd).toBeCloseTo(0.86, 5)

  const reduced = await recap('reduce')
  expect(reduced).toMatchObject({ name: 'Nova', killer: 'Nova', still: true })
  expect(reduced.labels).toEqual(['Nova'])
  expect(reduced.pace).toBeGreaterThan(0.85)
  expect(reduced.glide).toBe(0)
})

test.describe('phone recap', () => {
  // Hit the top wall near a corner of a phone: the right one with the layer
  // indicator in its narrow-screen spot, the left one with powers stacked in
  // the top-left timers.
  for (const [corner, width, height, x, powers] of [
    ['right', 375, 667, 22800 - 100, []],
    ['right', 320, 568, 22800 - 40, []],
    ['left', 320, 568, 40, ['magnet', 'double', 'ghost']],
  ]) {
    test(`a top ${corner} recap at ${width} px stays clear of the HUD`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => window.round)
      await page.evaluate((powers) => {
        const p = window.round.player
        window.round.snakes = [p]
        for (const k in p.effects) p.effects[k] = 0
        for (const power of powers) p.activate(power)
      }, powers)
      if (powers.length) await expect(page.locator('#effects')).toContainText('Ghost')
      await page.evaluate(async (x) => {
        const { Renderer } = await import('/src/render.js')
        // On each recap frame, record the screen boxes of the contact area
        // and the label, and every HUD element showing at that moment.
        const ids = ['record', 'current', 'leader', 'help', 'sound', 'pause', 'depth', 'effects', 'bonus']
        const hud = () =>
          ids
            .map((id) => document.getElementById(id))
            .filter((el) => el.checkVisibility() && el.getBoundingClientRect().width)
            .map((el) => ({ id: el.id, ...el.getBoundingClientRect().toJSON() }))
        window.frames = []
        const drawRecap = Renderer.prototype.drawRecap
        Renderer.prototype.drawRecap = function (recap, ...rest) {
          const point = this.c.getTransform().transformPoint(recap)
          const mark = { x: point.x / devicePixelRatio, y: point.y / devicePixelRatio, r: 24 }
          window.frames.push({ mark, hud: hud() })
          return drawRecap.call(this, recap, ...rest)
        }
        const fillText = CanvasRenderingContext2D.prototype.fillText
        CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
          if (text === 'Border') {
            const { e, f } = this.getTransform()
            const half = (this.measureText(text).width + 22) / 2
            const [cx, cy] = [e / devicePixelRatio, f / devicePixelRatio]
            window.frames.at(-1).label = { left: cx - half, right: cx + half, top: cy - 15, bottom: cy + 13 }
          }
          return fillText.call(this, text, ...rest)
        }
        const p = window.round.player
        p.x = x
        p.y = p.radius + 1
        p.angle = p.target = -Math.PI / 2
      }, x)
      await expect(page.locator('#reason')).toHaveText('You hit the border')
      const frames = await page.evaluate(() => window.frames)
      expect(frames.length).toBeGreaterThan(0)
      const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
      for (const { mark, label, hud } of frames) {
        const contact = { left: mark.x - mark.r, right: mark.x + mark.r, top: mark.y - mark.r, bottom: mark.y + mark.r }
        for (const box of hud) {
          expect(overlaps(contact, box), `contact under #${box.id}`).toBe(false)
          expect(overlaps(label, box), `label under #${box.id}`).toBe(false)
        }
      }
    })
  }
})

test('the header shows the peak after a drain, and records survive Main menu and reload', async ({
  page,
}) => {
  const run = async (peak, score) => {
    // A pellet at spawn can score on the first tick: wait for the new World itself.
    await page.evaluate(() => (window.round = null))
    await page.locator('#start').click()
    await page.waitForFunction(() => window.round)
    return page.evaluate(
      ([peak, score]) => {
        const w = window.round
        const p = w.player
        w.snakes = [p]
        w.food = new w.food.constructor([])
        p.score = peak
        p.score = score
        return p.peak
      },
      [peak, score],
    )
  }
  let peak = await run(90, 40)
  await page.evaluate(() => (window.round.player.x = 1))
  await expect(page.locator('#title')).toHaveText('New best!')
  await page.locator('#home').click()
  await expect(page.locator('#best')).toHaveText(String(peak))
  // Leaving a paused run through the menu keeps its record.
  peak = await run(95, 95)
  await page.locator('#pause').click()
  await page.locator('#home').click()
  await expect(page.locator('#best')).toHaveText(String(peak))
  // So does closing the page mid-run.
  peak = await run(98, 98)
  await page.reload()
  await expect(page.locator('#best')).toHaveText(String(peak))
})

test('resizing a paused run redraws the arena', async ({ page }) => {
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  await page.locator('#pause').click()
  await page.setViewportSize({ width: 900, height: 640 })
  const lit = () =>
    page.locator('#field').evaluate((canvas) => {
      const { width, height } = canvas
      const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
      let sum = 0
      for (let i = 0; i < pixels.length; i += 4 * 97) sum += pixels[i] + pixels[i + 1] + pixels[i + 2]
      return { width: width / devicePixelRatio, lit: sum > 0 }
    })
  await expect.poll(lit).toEqual({ width: 900, lit: true })
})

test('buttons release focus during play so Enter cannot press them', async ({ page }) => {
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  await page.locator('#pause').click()
  await page.locator('#again').click()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await expect(page.locator('#finish')).toHaveJSProperty('open', false)
  const label = await page.locator('#sound').getAttribute('aria-label')
  await page.locator('#sound').click()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await expect(page.locator('#sound')).not.toHaveAttribute('aria-label', label)
})

test('boost sparks keep the same rate at 60 Hz and 144 Hz', async ({ page }) => {
  const counts = await page.evaluate(async () => {
    const { Renderer } = await import('/src/render.js')
    const { World } = await import('/src/world.js')
    const r = new Renderer(document.createElement('canvas'))
    const w = new World(0, false)
    w.player.boost = true
    let total = 0
    const burst = r.burst
    r.burst = function (x, y, color, n) {
      total += n
      burst.call(this, x, y, color, n)
    }
    const second = (hz) => {
      total = 0
      for (let i = 0; i < hz; i++) r.game(w, 1 / hz)
      return total
    }
    return [second(60), second(144)]
  })
  expect(Math.abs(counts[0] - counts[1])).toBeLessThanOrEqual(1)
  expect(counts[0]).toBeGreaterThanOrEqual(119)
})

test('a record saved in another tab is kept, and a lower run here is not a new best', async ({
  page,
  context,
}) => {
  const other = await context.newPage()
  await other.goto('/')
  // Both tabs are open before either has a record. Hook the second like beforeEach.
  await other.evaluate(async () => {
    const { World } = await import('/src/world.js')
    const step = World.prototype.step
    World.prototype.step = function () {
      window.round = this
      step.call(this)
    }
  })
  const pauseAt = async (tab, score) => {
    await tab.locator('#start').click()
    await tab.waitForFunction(() => window.round)
    await tab.evaluate((score) => {
      const w = window.round
      w.snakes = [w.player]
      w.food = new w.food.constructor([])
      w.player.score = score
    }, score)
    await tab.locator('#pause').click()
  }
  await pauseAt(page, 50)
  await pauseAt(other, 95)
  await other.locator('#home').click()
  await expect(other.locator('#best')).toHaveText('95')
  await page.locator('#again').click()
  await page.evaluate(() => (window.round.player.x = 1))
  await expect(page.locator('#reason')).toHaveText('You hit the border')
  await expect(page.locator('#title')).toHaveText('Game over')
  await expect(page.locator('#summary')).toContainText('Best95')
  await page.locator('#home').click()
  await expect(page.locator('#best')).toHaveText('95')
  expect(await page.evaluate(() => localStorage.getItem('rush-best'))).toBe('95')
})

test('a blur right after Resume keeps the game paused', async ({ page }) => {
  await page.locator('#start').click()
  await page.waitForFunction(() => window.round)
  await page.locator('#pause').click()
  await page.locator('#again').evaluate((button) => {
    button.click()
    window.dispatchEvent(new Event('blur'))
  })
  const tick = await page.evaluate(() => window.round.tick)
  await page.waitForTimeout(300)
  await expect(page.locator('#finish')).toHaveJSProperty('open', true)
  await expect(page.locator('#title')).toHaveText('Paused')
  expect(await page.evaluate(() => window.round.tick)).toBe(tick)
})

test('death rewinds, slows down, holds the arena still and ends on the results', async ({ page }) => {
  await page.clock.install({ time: new Date(0) })
  await page.clock.pauseAt(new Date(10000))
  await page.keyboard.press('Enter')
  await page.clock.runFor(80)
  await page.evaluate(() => {
    const w = window.round
    w.player = new w.player.constructor(300, 500, Math.PI, 0, 35)
    w.snakes = [w.player]
    w.food = new w.food.constructor()
  })
  await page.clock.runFor(1800)
  await expect(page.locator('#skip')).toBeVisible()
  await expect(page.locator('#replay')).toBeHidden()
  await expect(page.locator('#rewind')).toBeHidden()
  await expect(page.locator('#finish')).toBeHidden()
  await expect(page.locator('#depth')).toBeHidden()
  await expect(page.locator('#pause')).toBeHidden()
  const frozen = () => page.evaluate(() => {
    const w = window.round
    return [w.tick, w.player.x, w.viewRadius, w.food.drops.size, localStorage.getItem('rush-best')]
  })
  const atDeath = await frozen()
  expect(atDeath.at(-1)).toBe('35')
  await page.clock.runFor(300)
  await expect(page.locator('#rewind')).toBeHidden()
  await page.clock.runFor(180)
  await expect(page.locator('#replay')).toBeVisible()
  await expect(page.locator('#speed')).toHaveText('«')
  await expect(page.locator('#rewind svg')).toBeVisible()
  await page.keyboard.press('KeyP')
  await page.clock.runFor(540)
  await expect(page.locator('#rewind')).toBeHidden()
  await expect(page.locator('#speed')).toHaveText(/0\.[67]×/)
  await page.clock.runFor(1960)
  await expect(page.locator('#speed')).toHaveText('0.2×')
  await page.clock.runFor(350)
  await expect(page.locator('#speed')).toHaveText('HIT')
  expect(await frozen()).toEqual(atDeath)
  await page.clock.runFor(900)
  await expect(page.locator('#replay')).toBeHidden()
  await expect(page.locator('#finish')).toBeVisible()
  await expect(page.locator('#reason')).toHaveText('You hit the border')
  await expect(page.locator('#title')).toHaveText('New best!')
})

test('a spike replay can be skipped and continued with Ghost', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 658 })
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.round)
  await page.evaluate(() => {
    const w = window.round
    const o = w.obstaclesAt(2).items.find(o => o.type === 'spikes')
    w.player = new w.player.constructor(o.x - 280, o.y, 0, 0, 210)
    w.snakes = [w.player]
    w.food = new w.food.constructor()
  })
  await expect(page.locator('#skip')).toBeVisible()
  expect((await page.locator('#track').boundingBox()).width).toBeGreaterThan(130)
  await page.getByRole('button', { name: 'Skip replay' }).click()
  await expect(page.locator('#rewind')).toBeHidden()
  await expect(page.locator('#reason')).toHaveText('You hit the spikes')
  await page.locator('#continue').click()
  await expect(page.locator('#effects')).toContainText('Ghost')
  await expect(page.locator('#score')).toHaveText('210')
  await page.evaluate(() => (window.round.player.x = 1))
  await expect(page.locator('#replay')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#title')).toHaveText('Game over')
  await expect(page.locator('#finish')).toBeVisible()
  await expect(page.locator('#continue')).toBeHidden()
})
