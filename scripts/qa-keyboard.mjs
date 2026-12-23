import { confirmFirstCareer } from './driver-entry.mjs'
import { driveKeyboard } from './keyboard-driver.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const web = await createServer({ server: { host: '127.0.0.1', port: 5191, strictPort: true } })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
try {
  await web.listen()
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-300))
  })
  const click = (k) => page.click('[data-act="' + k + '"]', { timeout: 8000 })
  await page.goto('http://127.0.0.1:5191/?qa')
  await click('career')
  await confirmFirstCareer(page)
  await click('map')
  await click('run.0')
  await page.waitForSelector('.hud')
  await driveKeyboard(page)
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1')))
  console.log(await page.locator('.finish-title').innerText(), profile.credits, profile.topSpeed)
  assert.ok(profile.wins.includes(0))

  await page.click('[data-act="watch"]', { timeout: 3000 })
  await page.waitForSelector('.replay')
  const tape = await page.evaluate(() => {
    const { tape, session } = window.nightTest
    return { end: tape.end, time: session.time, frames: tape.size }
  })
  assert.equal(tape.end, tape.time)
  assert.equal(tape.frames, 1 + Math.ceil(tape.end * 25 - 1e-6))
  await page.keyboard.press('Escape')
  await page.waitForSelector('.results')
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1'))),
    profile,
  )
  console.log('Live replay', tape)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await web.close()
}
