import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(0) })
  await page.clock.pauseAt(new Date(10000))
  await page.goto('/')
})

async function observe(page) {
  await page.evaluate(async () => {
    const { Ocean } = await import('/src/reef/ocean.js')
    const step = Ocean.prototype.step
    Ocean.prototype.step = function () {
      window.reef = this
      step.call(this)
    }
  })
}

test('starter selection persists, controls steer and pause, and the first meal fills the bar', async ({
  page,
}) => {
  await page.keyboard.press('ArrowRight')
  await page.reload()
  await expect(page.locator('#style')).toHaveText('Boba')
  await observe(page)
  await page.keyboard.press('Enter')
  await page.clock.runFor(960)
  await expect(page.locator('#level')).toHaveText('Lv. 1 · Boba')
  await expect(page.locator('#score')).toHaveText('1')
  await expect(page.locator('#meter')).toHaveJSProperty('value', 2)
  await page.keyboard.down('KeyW')
  await page.keyboard.down('Space')
  await page.clock.runFor(280)
  await expect(page.locator('#finish')).toBeHidden()
  expect(await page.evaluate(() => window.reef.player.speed)).toBeGreaterThan(220)
  expect(await page.evaluate(() => window.reef.player.target)).toBeCloseTo(-Math.PI / 2)
  await page.keyboard.up('Space')
  await page.keyboard.up('KeyW')
  await page.keyboard.press('Escape')
  await expect(page.locator('#title')).toHaveText('Paused')
  await page.locator('#again').click()
  await expect(page.locator('#finish')).toBeHidden()
})

test('evolving updates the form, target and meter, then winning allows a fresh game', async ({
  page,
}) => {
  await observe(page)
  await page.keyboard.press('Enter')
  await page.clock.runFor(80)
  for (const [i, kind] of ['Puff', 'Manta', 'Shark', 'Sea Dragon', 'Win'].entries()) {
    await expect(page.locator('#goal')).toContainText(kind)
    await page.evaluate(async () => {
      const { creature } = await import('/src/reef/ocean.js')
      const o = window.reef
      o.populate = false
      o.growth = o.goal - 1
      const p = o.player
      o.animals = [p, creature(p.x, p.y, 12, 0, 0)]
    })
    await page.clock.runFor(100)
    if (i < 4) {
      await expect(page.locator('#level')).toHaveText('Lv. ' + (i + 2) + ' · ' + kind)
      await expect(page.locator('#meter')).toHaveJSProperty('value', 0)
      await expect(page.locator('#toast')).toBeVisible()
    }
  }
  await expect(page.locator('#title')).toHaveText('Reef champion!')
  await page.locator('#again').click()
  await expect(page.locator('#score')).toHaveText('0')
  await expect(page.locator('#level')).toHaveText('Lv. 1 · Pip')
  await expect(page.locator('#best')).toHaveText('5')
})

test('a bigger creature ends the run and the record is saved separately', async ({ page }) => {
  await observe(page)
  await page.locator('#start').click()
  await page.clock.runFor(960)
  await page.evaluate(() => {
    const { player, animals } = window.reef
    Object.assign(animals[1], { x: player.x, y: player.y, radius: 60, kind: 5 })
  })
  await page.clock.runFor(80)
  await expect(page.locator('#reason')).toHaveText('A bigger Shark ate you.')
  await page.reload()
  await expect(page.locator('#best')).toHaveText('1')
  expect(await page.evaluate(() => localStorage.getItem('rush-best'))).toBeNull()
})

test.describe('phone', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  })
  test('drag steers, second touch boosts and release clears the stick', async ({ page }) => {
    await observe(page)
    await page.locator('#start').tap()
    await page.clock.runFor(50)
    const session = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints })
    const finger = { x: 80, y: 550, id: 1 }
    await touch('touchStart', finger)
    finger.y -= 60
    await touch('touchMove', finger)
    await touch('touchStart', finger, { x: 320, y: 550, id: 2 })
    await page.clock.runFor(160)
    expect(await page.evaluate(() => window.reef.player.target)).toBeCloseTo(-Math.PI / 2)
    expect(await page.evaluate(() => window.reef.player.boost)).toBe(true)
    await touch('touchEnd')
    await page.clock.runFor(50)
    await expect(page.locator('#stick')).toBeHidden()
    expect(await page.evaluate(() => window.reef.player.boost)).toBe(false)
    await page.locator('#pause').tap()
    await page.locator('#home').tap()
    await expect(page.locator('#start')).toBeVisible()
  })
})
