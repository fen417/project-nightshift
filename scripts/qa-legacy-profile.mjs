// Fully synthetic files exported by actual 0.19.0 and 0.20.0 codecs.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, watch: null }, logLevel: 'error' })
let browser
try {
  await server.listen()
  browser = await chromium.launch(
    process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' },
  )
  for (const [version, file] of [
    ['0.19.0', 'career-019-solo.json'],
    ['0.20.0', 'career-020-pilot.json'],
  ]) {
    const fixture = fileURLToPath(new URL('../tests/fixtures/' + file, import.meta.url))
    const expected = JSON.parse(await readFile(fixture, 'utf8')).profile
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const click = (a) => page.locator('[data-act="' + a + '"]').click()
    await page.goto(server.resolvedUrls.local[0])
    await click('profiles')
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('profile.import-1')])
    await chooser.setFiles(fixture)
    assert.equal(await page.locator('#driver').inputValue(), expected.name)
    await click('profile.confirm')
    await page.reload()
    assert.equal(await page.locator('.profile-trigger b').textContent(), expected.name)
    assert.equal(await page.evaluate(() => localStorage.getItem('nightshift.career-v1')), null)
    const saved = () => page.evaluate(() => localStorage.getItem('nightshift.career-v1.2'))
    const before = await saved()
    await click('history')
    await page.keyboard.press('End')
    await page.keyboard.press('Escape')
    assert.equal(await saved(), before)
    await click('profiles')
    const [download] = await Promise.all([page.waitForEvent('download'), click('profile.export-1')])
    const actual = JSON.parse(await readFile(await download.path(), 'utf8')).profile
    assert.deepEqual(actual.legacyDistricts, [0, 1, 2, 3])
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(actual[key], value, key)
    assert.equal(actual.careerPending, undefined)
    await page.keyboard.press('Escape')
    await click('career')
    assert.equal(await page.locator('.driver-setup').count(), 0)
    // Immediately after the user's deliberate start a legacy pilot adopts
    // that browser's previous rival skill, without changing any prior fields.
    const playing = JSON.parse(await saved())
    const { difficulty, ...same } = playing
    assert.equal(difficulty, 1)
    assert.deepEqual(same, JSON.parse(before))
    console.log(
      version,
      '-> slot import, reload, history, export, start without registration; every original field retained',
    )
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
