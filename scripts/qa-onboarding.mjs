// Drive the shipped menu, profile vault and HUD; no simulation hooks or edited saves.
import { confirmPilotName } from './driver-entry.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'

const dist = process.argv.includes('--dist'),
  menuOnly = process.argv.includes('--menu-only'),
  hudOnly = process.argv.includes('--hud-only')
const server = dist
  ? await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
  : await createServer({ server: { host: '127.0.0.1', port: 0, watch: null }, logLevel: 'error' })
let browser
try {
  if (!dist) await server.listen()
  browser = await chromium.launch({
    args: ['--mute-audio', '--no-sandbox'],
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    ...(process.env.NS_SOFTWARE_GL === '1'
      ? {
          args: [
            '--enable-unsafe-swiftshader',
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--disable-dev-shm-usage',
          ],
        }
      : {}),
  })
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true })
  const errs = []
  await p.route(/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i, route => route.abort())
  p.on('pageerror', (e) => errs.push(e.message))
  p.setDefaultTimeout(30_000)
  p.setDefaultNavigationTimeout(process.env.NS_SOFTWARE_GL === '1' ? 120_000 : 30_000)
  await p.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false }))
    window.driverPad = { buttons, sampled: false }
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => {
        window.driverPad.sampled = true
        return [
          {
            id: 'QA Standard Gamepad',
            connected: true,
            index: 0,
            mapping: 'standard',
            axes: [0, 0, 0, 0],
            buttons,
          },
        ]
      },
    })
  })
  const pad = async (index) => {
    for (const state of [true, false]) {
      await p.evaluate(
        ([i, s]) => {
          window.driverPad.sampled = false
          window.driverPad.buttons[i] = { value: +s, pressed: s }
        },
        [index, state],
      )
      await p.waitForFunction(() => window.driverPad.sampled)
    }
  }
  const click = (a) => p.locator('[data-act="' + a + '"]').click()
  const read = (key = 'nightshift.career-v1') => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
  await p.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
  await p.locator('#driver-name').waitFor()
  await p.locator('#driver-name').fill('---')
  await p.locator('#driver-name-confirm').click()
  assert.match(await p.locator('#driver-name-error').innerText(), /букву или цифру/)
  await confirmPilotName(p, 'Пилот QA')
  assert.equal((await read()).name, 'Пилот QA')
  assert.ok((await read()).careerPending)
  await p.reload({ waitUntil: 'domcontentloaded' })
  await p.locator('.profile-trigger').waitFor()
  assert.equal(await p.locator('#driver-name').count(), 0)
  await click('config')
  await p.selectOption('[data-opt=quality]', '0')
  await p.selectOption('[data-opt=difficulty]', '0')
  await p.selectOption('[data-opt=mode]', 'Arcade')
  await click('home')
  await click('career')
  assert.equal(await p.locator('#driver-level').inputValue(), '0')
  assert.equal(await p.locator('[data-starter-car]').count(), 3)
  assert.deepEqual(
    await p
      .locator('[data-starter-car]')
      .evaluateAll((rows) => rows.map((e) => Number(e.dataset.starterCar))),
    [7, 8, 9],
  )
  assert.equal(await p.locator('.car-meter').count(), 4)
  await p.waitForFunction(() =>
    [...document.querySelectorAll('.setup-garage img')].every((i) => i.complete && i.naturalWidth >= 300),
  )
  for (const id of [7, 8, 9]) {
    await click('setup.car-' + id)
    assert.ok(
      (await p.locator('.starter-hero-img').getAttribute('src')).endsWith(
        ['yarix', 'volf', 'verto'][id - 7] + '.webp',
      ),
    )
  }
  assert.equal((await read()).name, 'Пилот QA')
  await p.locator('#driver').fill('Не сохранён')
  await p.keyboard.press('Escape')
  assert.equal((await read()).name, 'Пилот QA')
  await click('profiles')
  assert.equal(await p.locator('[data-act="profile.rename-0"]').count(), 1)
  await click('profile.new-1')
  await p.locator('[data-act="setup.car-8"]').tap()
  await p.locator('[data-act="setup.cancel"]').tap()
  assert.equal(await read('nightshift.career-v1.2'), null)
  await p.keyboard.press('Escape')

  await click('career')
  await p.getByLabel('Позывной').fill('Ярикс')
  await p.locator('#driver-level').focus()
  await pad(15)
  await pad(15) // Novice -> Expert.
  assert.equal(await p.locator('#driver-level').inputValue(), '2')
  await pad(13)
  await pad(15)
  await pad(0)
  assert.equal(await p.locator('.setup-spec h3').innerText(), 'VOLF PLUS')
  await pad(14)
  await pad(0)
  assert.equal(await p.locator('[aria-pressed=true][data-starter-car]').getAttribute('data-starter-car'), '7')
  console.log(
    'Three actual model choices, keyboard and touch cancellation, gamepad D-pad/A selection: Yarix, Expert',
  )
  const captures = process.env.CAPTURES
  if (captures) await mkdir(captures, { recursive: true })
  for (const [width, height] of [
    [320, 600],
    [390, 844],
    [844, 390],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height })
    assert.ok(await p.locator('.screen').evaluate((e) => e.scrollWidth <= e.clientWidth))
    assert.equal(await p.locator('#starter-7').getAttribute('aria-pressed'), 'true')
    if (captures && [390, 1280].includes(width)) {
      await p.locator('.screen').evaluate((e) => (e.scrollTop = 0))
      await p.evaluate(() => document.fonts.ready)
      await p.screenshot({
        animations: 'disabled',
        timeout: 90_000,
        path: join(captures, 'onboarding-' + width + 'x' + height + '.png'),
      })
    }
  }
  await p.setViewportSize({ width: 640, height: 360 })
  await pad(13)
  assert.equal(await p.locator(':focus').getAttribute('id'), 'register-driver')
  await p.keyboard.press('Enter')
  const created = await read()
  assert.deepEqual(
    [created.name, created.credits, created.difficulty, created.car, created.cars.map((b) => b.id)],
    ['Ярикс', 6500, 2, 7, [7]],
  )
  assert.equal(created.careerPending, undefined)
  console.log('New stored profile: Yarix SCP-10 only, Expert, 6500 CR, no repeat grant')
  if (!menuOnly) {
    await p.locator('.hud').waitFor({ timeout: 150_000 })
    console.log('3D career HUD reached directly from registration (software/WebGL when opted in)')
  }
  if (!hudOnly) {
    await p.reload({ waitUntil: 'domcontentloaded' })
    await click('config')
    assert.equal(await p.locator('[data-opt=difficulty]').inputValue(), '2')
    assert.equal(await p.locator('[data-opt=mode]').inputValue(), 'Arcade')
    await p.selectOption('[data-opt=difficulty]', '1')
    assert.equal((await read()).difficulty, 1)
    await p.keyboard.press('Escape')
    await click('profiles')
    await click('profile.new-1')
    await p.locator('#driver').fill('Верто')
    await p.locator('#driver-level').selectOption('0')
    await click('setup.car-9')
    await click('setup.confirm')
    assert.equal((await read('nightshift.career-v1.2')).car, 9)
    await p.reload({ waitUntil: 'domcontentloaded' })
    await click('profiles')
    await click('profile.open-0')
    await click('config')
    assert.equal(await p.locator('[data-opt=difficulty]').inputValue(), '1')
    assert.equal(await p.locator('[data-opt=mode]').inputValue(), 'Arcade')
    await p.keyboard.press('Escape')
    await click('career')
    assert.equal(await p.locator('.driver-setup').count(), 0)
    assert.equal((await read()).cars.length, 1)
    console.log(
      'Slot selection restores rival level; global handling unchanged; existing pilot bypasses registration',
    )
  }
  assert.deepEqual(errs, [])
} finally {
  await browser?.close()
  await server.close()
}
