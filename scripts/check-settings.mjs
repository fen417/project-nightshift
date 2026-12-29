// Run against the built site. Dynamic WebP paths can pass type checking even if
// a file is missing or its name was changed by the packaging step.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { confirmPilotName } from './driver-entry.mjs'

const server = await preview({ preview: { host: '127.0.0.1', port: 5192 } })
let browser
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    args: ['--mute-audio'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(server.resolvedUrls.local[0])
  await confirmPilotName(page)
  await page.click('[data-act=config]')
  const panel = page.locator('[data-graphics]')
  const description = page.locator('[data-preview]')
  const quality = panel.locator('[data-opt=quality]')
  const saved = () => page.evaluate(() => localStorage.getItem('nightshift.settings'))

  async function checkPair(key) {
    assert.equal(await description.getAttribute('data-preview'), key)
    const widths = await description.locator('img').evaluateAll((images) =>
      Promise.all(
        images.map(async (image) => {
          await image.decode()
          return image.naturalWidth
        }),
      ),
    )
    assert.ok(widths.length === 2 && widths.every(Boolean), key)
  }

  const initial = await saved()
  const fields = await panel.locator('select,input').all()
  for (const field of fields) {
    if (await field.isHidden()) continue
    await field.hover()
    await checkPair((await field.getAttribute('data-opt')) || (await field.getAttribute('data-detail')))
  }
  assert.equal(await saved(), initial, 'Hover must not save settings')
  for (const field of await panel.locator('select').all()) {
    const key = (await field.getAttribute('data-opt')) || (await field.getAttribute('data-detail'))
    for (const option of await field.locator('option').all()) {
      await field.selectOption(await option.getAttribute('value'))
      await checkPair(key)
    }
  }
  await panel.locator('[data-opt=renderPercent]').focus()
  await checkPair('renderPercent')
  await quality.selectOption('3')
  const bloom = panel.locator('[data-detail=bloom]')
  await bloom.uncheck()
  assert.equal(await quality.inputValue(), '4')
  await quality.selectOption('2')
  assert.ok(await bloom.isChecked())
  await quality.selectOption('4')
  assert.ok(!(await bloom.isChecked()))

  for (const tab of await page.getByRole('tab').all()) {
    await tab.click()
    assert.equal(await tab.getAttribute('aria-selected'), 'true')
    assert.equal(await page.getByRole('tabpanel').count(), 1)
  }
  await page.keyboard.press('Escape')
  await page.waitForSelector('.menu [data-act=config]')
  assert.deepEqual(errors, [])
  console.log('Settings OK —', fields.length, 'graphics controls, comparison images, custom profile and tabs')
} finally {
  await browser?.close()
  await server.close()
}
