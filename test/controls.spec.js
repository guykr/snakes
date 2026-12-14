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
  await page.locator('#again').click()
  await expect(page.locator('#score')).toHaveText('0')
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
