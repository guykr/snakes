import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { copyFile, mkdir } from 'node:fs/promises'

test('the single HTML file plays offline without sibling assets', async ({
  page,
  context,
}, testInfo) => {
  const file = testInfo.outputPath('game.html')
  await mkdir(testInfo.outputDir, { recursive: true })
  await copyFile('dist/index.html', file)
  await context.setOffline(true)
  await page.goto(pathToFileURL(file).href)
  await expect(page.locator('h1 img')).toHaveJSProperty('complete', true)
  expect(await page.locator('h1 img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0)
  await page.locator('#start').click()
  await expect(page.locator('#score')).not.toHaveText('0')
})
