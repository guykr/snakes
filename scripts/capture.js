import { chromium } from '@playwright/test'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

await mkdir('previews', { recursive: true })
const output = await mkdtemp('previews/capture-')
console.log(`Saving screenshots in ${output}`)

const browser = await chromium.launch()
try {
  for (const [name, width, height] of [['desktop', 1280, 720], ['phone', 390, 844]]) {
    const phone = name === 'phone'
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: phone,
      hasTouch: phone,
      deviceScaleFactor: phone ? 3 : 1,
      offline: true,
    })
    // Freeze the clock before navigation so the same frames and pickups can be compared.
    await page.clock.install({ time: new Date(0) })
    await page.clock.pauseAt(new Date(10000))
    await page.addInitScript(() => {
      let seed = 42
      Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    })
    await page.goto(pathToFileURL('dist/index.html').href)
    await page.evaluate(() => document.fonts.ready)
    const capture = (scene) =>
      page.screenshot({ path: `${output}/${name}-${scene}.png`, animations: 'disabled' })

    await page.clock.runFor(160)
    await capture('menu')
    await page.keyboard.press('Enter')
    await page.clock.runFor(960)
    await page.locator('#score').waitFor({ state: 'visible' })
    await capture('play')
    await page.close()
  }
} finally {
  await browser.close()
}
