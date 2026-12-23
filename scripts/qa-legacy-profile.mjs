// Synthetic fixture exported by 0.19.0 (4d0f4ac); no user files or profiles.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const fixture = fileURLToPath(new URL('../tests/fixtures/career-019-solo.json', import.meta.url))
const expected = JSON.parse(await readFile(fixture, 'utf8')).profile
const server = await createServer({ server: { host: '127.0.0.1', port: 0, watch: null }, logLevel: 'error' })
let browser
try {
  await server.listen()
  browser = await chromium.launch(
    process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' },
  )
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (action) => page.locator('[data-act="' + action + '"]').click()
  await page.goto(server.resolvedUrls.local[0])
  await click('profiles')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('profile.import-1')])
  await chooser.setFiles(fixture)
  assert.equal(await page.locator('#driver').inputValue(), expected.name)
  await click('profile.confirm')
  await page.reload()
  assert.equal(await page.locator('.profile-trigger b').textContent(), expected.name)
  // Reading the archive must not mutate the active pilot or their save.
  const saved = () => page.evaluate(() => localStorage.getItem('nightshift.career-v1.2'))
  const before = await saved()
  await click('history')
  await page.keyboard.press('End')
  await page.keyboard.press('Escape')
  assert.equal(await saved(), before)
  await click('profiles')
  const [download] = await Promise.all([page.waitForEvent('download'), click('profile.export-1')])
  const actual = JSON.parse(await readFile(await download.path(), 'utf8')).profile
  const { legacyDistricts, ...oldFields } = actual
  assert.deepEqual(legacyDistricts, [0, 1, 2, 3])
  assert.deepEqual(oldFields, expected)
  assert.deepEqual(errors, [])
  console.log(
    '0.19.0 JSON -> 0.20.0 slot import -> reload -> archive -> JSON export: all original fields unchanged; four district captures retained',
  )
} finally {
  await browser?.close()
  await server.close()
}
