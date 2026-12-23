// Exercise the actual menu with no game test hooks or seeded profile.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'

const production = process.argv.includes('--dist')
const server = production
  ? await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
  : await createServer({
      server: { host: '127.0.0.1', port: 0, watch: null },
      logLevel: 'error',
    })
let browser
try {
  if (!production) await server.listen()
  console.log(production ? 'Local production dist' : 'Vite development build')
  const executable = process.env.CHROME_PATH
  browser = await chromium.launch(
    executable ? { executablePath: executable } : { channel: process.env.CHANNEL || 'chrome' },
  )
  const page = await browser.newPage({ viewport: { width: 1380, height: 780 }, hasTouch: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(12000)
  // Emulate browser gamepad samples; do not access application state.
  await page.addInitScript(() => {
    window.historyPad = {
      id: 'Virtual Gamepad',
      connected: true,
      mapping: 'standard',
      index: 0,
      axes: [0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => {
        window.historyPad.sampled = true
        return [window.historyPad]
      },
    })
  })
  const tapPad = async (i) => {
    for (const pressed of [true, false]) {
      await page.evaluate(
        ([n, v]) => {
          window.historyPad.sampled = false
          window.historyPad.buttons[n] = { value: Number(v), pressed: v }
        },
        [i, pressed],
      )
      await page.waitForFunction(() => window.historyPad.sampled)
    }
  }
  await page.goto(server.resolvedUrls.local[0])
  const button = page.getByRole('button', { name: /история обновлений/i })
  const versions = page.locator('.history details')
  const jump = page.getByLabel('Перейти к версии')
  const selected = () => page.locator('.history summary:focus span').textContent()
  await button.waitFor()
  const version = await page.locator('meta[name="application-version"]').getAttribute('content')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  assert.equal(await selected(), version)
  assert.ok((await versions.count()) >= 22)
  assert.ok(await versions.first().locator('ul').isVisible())
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.ok(await versions.nth(1).locator('ul').isVisible())
  await page.keyboard.press('End')
  assert.equal(await selected(), '0.1.0')
  await page.keyboard.press('Space')
  assert.ok(await versions.last().locator('ul').isVisible())
  await page.keyboard.press('Home')
  assert.equal(await selected(), version)
  await page.keyboard.press('Escape')
  assert.ok(await button.evaluate((el) => document.activeElement === el))
  await page.keyboard.press('Enter')
  await page.keyboard.press('Shift+Tab')
  assert.ok(await jump.evaluate((el) => document.activeElement === el))
  await jump.selectOption({ label: '0.16.1' })
  assert.equal(await selected(), '0.16.1')
  assert.ok(
    await page.locator('.history details[open] li').filter({ hasText: 'Noise Complaint' }).isVisible(),
  )
  await page.keyboard.press('Escape')

  // Starting after Escape with the archive item focused, use only the pad.
  await tapPad(0)
  assert.equal(await selected(), version)
  const previousVersion = await versions.nth(1).locator('summary span').innerText()
  await tapPad(13)
  assert.equal(await selected(), previousVersion)
  await tapPad(0)
  assert.ok(await versions.nth(1).locator('ul').isVisible())
  // Move back to the header: arrows on a closed native select choose, A opens.
  await tapPad(12)
  await tapPad(12)
  assert.ok(await jump.evaluate((el) => document.activeElement === el))
  const target = await jump.locator('option').nth(3).innerText()
  await tapPad(15)
  await tapPad(15)
  await tapPad(15)
  assert.equal(await jump.locator('option:checked').textContent(), target)
  await tapPad(0)
  assert.equal(await selected(), target)
  await tapPad(1)
  assert.ok(await button.evaluate((el) => document.activeElement === el))
  console.log('Keyboard, virtual standard gamepad, version jump and focus restoration OK')
  const captures = process.env.CAPTURES
  if (captures) await mkdir(captures, { recursive: true })
  for (const [width, height] of [
    [320, 600],
    [390, 844],
    [844, 390],
    [600, 600],
    [1280, 720],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await button.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        document
          .querySelector('.hero')
          .getAnimations()
          .map((a) => a.finished),
      )
    })
    const fits = await button.evaluate((el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect()
      const overlap = [...document.querySelectorAll('footer > *')].some((item) => {
        const r = item.getBoundingClientRect()
        return r.width && r.left < right && r.right > left && r.top < bottom && r.bottom > top
      })
      return !overlap && left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight
    })
    assert.ok(fits, `Main menu at ${width} x ${height}`)
    if (captures && width === 1280) {
      await page.screenshot({ path: join(captures, 'menu-1280x720.png') })
    }
    await button.tap()
    await page.locator('.history-list').waitFor()
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() =>
      ['.history-screen', '.history-head', '.history-list'].filter((selector) => {
        const el = document.querySelector(selector)
        return el.scrollWidth > el.clientWidth
      }),
    )
    assert.deepEqual(overflow, [], `History at ${width} x ${height}`)
    if (captures && (width === 1280 || width === 390)) {
      await page.screenshot({ path: join(captures, `history-${width}x${height}.png`) })
    }
    await versions.first().locator('summary').tap()
    assert.ok(await versions.first().locator('ul').isHidden())
    if (captures && width === 1280) {
      await versions.nth(1).locator('summary').tap()
      await page.screenshot({ path: join(captures, 'archive-1280x720.png') })
    }
    await jump.selectOption({ label: '0.1.0' })
    await versions.last().locator('li').last().scrollIntoViewIfNeeded()
    await page.locator('.history-screen [data-act=home]').tap()
    await button.waitFor()
    console.log('History OK', width, height)
  }
  // A driver's assists and a rival's skill are independent saved controls.
  const settingsButton = page.locator('[data-act=config]')
  await settingsButton.click()
  const skill = page.getByLabel('Соперники')
  const mode = page.locator('[data-opt=mode]')
  assert.equal(await mode.inputValue(), 'Balanced')
  await skill.selectOption({ label: 'Эксперт' })
  await page.reload()
  await settingsButton.click()
  assert.equal(await skill.inputValue(), '2')
  assert.equal(await mode.inputValue(), 'Balanced')
  await mode.selectOption({ label: 'Arcade' })
  assert.equal(await skill.inputValue(), '2')
  console.log('Rival skill persists independently of handling; Expert + Balanced, then Expert + Arcade')
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
