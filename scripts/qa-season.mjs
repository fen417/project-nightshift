// Production-client cross-feature path: old save -> earned kit -> visual save/reload -> district rematch.
// No ?qa / dev globals, no injected career or simulation state, no screenshots, no public calls.
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
const sw = process.env.NS_SOFTWARE_GL === '1'
const server = await preview({
  configFile: false,
  logLevel: 'error',
  preview: { host: '127.0.0.1', port: 0 },
})
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: sw ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] : [],
})
try {
  const p = await browser.newPage({
    viewport: sw ? { width: 640, height: 360 } : { width: 1024, height: 640 },
  })
  p.setDefaultTimeout(sw ? 120000 : 45000)
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error('PAGE', e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error('CONSOLE', m.text())
    }
  })
  const a = (act) => p.locator('[data-act="' + act + '"]').first()
  const click = async (act) => {
    console.log('Action', act)
    try {
      return await a(act).click()
    } catch (error) {
      console.error('UI', (await p.locator('body').innerText()).slice(-1200))
      throw error
    }
  }
  const fixture = fileURLToPath(new URL('../tests/fixtures/career-0234-pilot.json', import.meta.url))
  const old = JSON.parse(await readFile(fixture, 'utf8')).profile
  await p.goto(server.resolvedUrls.local[0])
  assert.equal(
    await p.locator('meta[name=application-version]').getAttribute('content'),
    JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version,
  )
  assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
  await click('config')
  await p.selectOption('[data-opt=quality]', '0')
  await p.keyboard.press('Escape')
  await click('profiles')
  const [f] = await Promise.all([p.waitForEvent('filechooser'), click('profile.import-1')])
  await f.setFiles(fixture)
  assert.equal(await p.locator('#driver').inputValue(), old.name)
  await click('profile.confirm')
  await p.reload()
  assert.equal(await p.locator('.profile-trigger b').textContent(), old.name)
  await click('garage')
  await click('tab.style')
  await p.waitForSelector('.aero-options')
  assert.ok(await a('aero.2').isEnabled(), 'first district 0.23.4 earned reward')
  assert.ok(await a('aero.3').isDisabled(), 'next district is not yet captured')
  await click('aero.2')
  await click('stylegroup.graphics')
  await click('stylesection.layers')
  await click('addlayer')
  await click('layercolor.1')
  await click('addlayer')
  await click('stylegroup.designs')
  await click('designslot.1')
  await click('savedesign')
  await click('apply')
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1.2')))
  const saved1 = await saved()
  assert.equal(saved1.cars.find((x) => x.id === old.car).aero, 2)
  assert.equal(saved1.cars.find((x) => x.id === old.car).layers.length, 2)
  assert.deepEqual(saved1.wins, old.wins)
  assert.deepEqual(saved1.records, old.records)
  assert.ok(saved1.credits < old.credits)
  await p.reload()
  await click('garage')
  await click('tab.style')
  await click('stylegroup.designs')
  await click('designslot.1')
  await click('loaddesign')
  await click('stylegroup.body')
  assert.equal(await a('aero.2').getAttribute('aria-pressed'), 'true')
  await click('stylegroup.graphics')
  await click('stylesection.layers')
  assert.ok(await a('layer.1').isEnabled())
  await p.keyboard.press('Escape')
  if (!(await a('career').count())) await click('home')
  await click('career')
  await p.waitForSelector('.hud')
  await p.keyboard.press('m')
  await a('sector.0').click()
  if (!(await a('crown.0').count())) await a('spot.0').click()
  assert.match(await a('crown.0').textContent(), /реванш/i)
  await click('crown.0')
  await p.waitForSelector('.hud')
  // A new race attaches its own input after async loading; wait until its real HUD clock starts.
  const hud = () =>
    p.evaluate(() => ({
      speed: document.querySelector('#speed')?.textContent,
      time: document.querySelector('#time')?.textContent,
      signal: document.querySelector('#signal')?.textContent,
      text: document.body.innerText.slice(-950),
    }))
  try {
    await p.waitForFunction(
      () => /[1-9]/.test(document.querySelector('#time')?.textContent || ''),
      undefined,
      { timeout: 150000 },
    )
  } catch (e) {
    console.error('HUD before green', await hud(), errors)
    throw e
  }
  console.log('Green', await hud())
  await p.keyboard.up('w')
  await p.keyboard.down('w')
  await p
    .waitForFunction(
      () => Number(document.querySelector('#speed')?.textContent) > 25,
      {},
      { timeout: 125000 },
    )
    .catch(async (e) => {
      console.error('HUD under throttle', await hud(), errors)
      throw e
    })
  await p.keyboard.up('w')
  await p.keyboard.press('Escape')
  await a('resume').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Production career: imported real-format 0.23.4 save, retained City/not next reward, fitted two vinyl layers, paid from existing balance, restored garage project after reload, launched playable City rematch at >25 km/h and paused. No debug hooks.',
  )
} finally {
  await browser.close()
  await server.close()
}
