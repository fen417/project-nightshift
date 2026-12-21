import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const live = process.argv.includes('--public')
const friends = process.argv.includes('--friends')
const expected = readFileSync('dist/index.html', 'utf8').match(/assets\/index-[\w-]+\.js/)[0]
const url = live ? 'https://fen417.github.io/project-nightshift/' : 'http://127.0.0.1:5186/'
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
let web
const errors = []
const click = (p, act) => p.click('[data-act="' + act + '"]', { timeout: 12000 })
async function tab(hash = '') {
  const p = await browser.newPage({ viewport: { width: 1440, height: 860 } })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-300))
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
  })
  const res = await p.goto(url + '?revision=' + Date.now() + hash, { timeout: 25000 })
  assert.ok(res.ok())
  assert.ok(
    (await p.locator('script[type=module]').first().getAttribute('src')).includes(expected),
    'Wrong build on ' + url + ' (expected ' + expected + ')',
  )
  return p
}
async function drive(p) {
  await p.waitForSelector('.hud', { timeout: 25000 })
  await p.keyboard.down('w')
  await p.waitForFunction(() => Number(document.getElementById('speed')?.textContent) >= 55)
  await p.keyboard.up('w')
  console.log('Driving', await p.locator('#speed').innerText(), await p.locator('#position').innerText())
  assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
}
try {
  if (!live) web = await preview({ preview: { port: 5186, host: '127.0.0.1', strictPort: true } })
  const p = await tab()
  if (friends) {
    await click(p, 'net')
    if (!live) await click(p, 'direct')
    await click(p, 'create')
    const code = await p.locator('code').innerText({ timeout: 26000 })
    const q = await tab('#join=' + code)
    assert.equal(await q.inputValue('#code'), code)
    await q.selectOption('#model', '1')
    await click(q, 'join')
    await q.waitForSelector('code', { timeout: 26000 })
    await Promise.all([p, q].map((t) => click(t, 'ready')))
    await Promise.all([p, q].map(drive))
    await p.keyboard.press('Escape')
    await q.waitForSelector('[data-act=career]', { timeout: 18000 })
  } else {
    await click(p, 'career')
    await click(p, 'run.0')
    await drive(p)
    await p.keyboard.press('c')
    await p.keyboard.press('Escape')
    await click(p, 'home')
    await click(p, 'garage')
    await click(p, 'tab.style')
  }
  assert.deepEqual(errors, [])
  console.log('Verified', url, expected)
} finally {
  await browser.close()
  await web?.close()
  if (errors.length) console.error(errors)
}
