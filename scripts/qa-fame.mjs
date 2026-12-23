// Exercise the real production entry point and profile import UI. No simulation
// hooks, screenshots, network lobbies or persistent changes to the user's browser.
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
const server = await preview({
  configFile: false,
  logLevel: 'error',
  preview: { host: '127.0.0.1', port: 0 },
})
let browser
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args:
      process.env.NS_SOFTWARE_GL === '1'
        ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage']
        : [],
  })
  const p = await browser.newPage({ viewport: { width: 900, height: 570 } }),
    errors = []
  p.setDefaultTimeout(120000)
  p.on('pageerror', (e) => errors.push(e.message))
  const act = (a) => p.locator('[data-act="' + a + '"]').first()
  const open = async (a) => {
    await act(a).click()
  }
  const fixture = fileURLToPath(new URL('../tests/fixtures/career-0234-pilot.json', import.meta.url))
  const old = JSON.parse(await readFile(fixture, 'utf8')).profile
  await p.goto(server.resolvedUrls.local[0])
  assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
  await open('dossier')
  await p.getByRole('heading', { name: 'Список известности' }).waitFor()
  assert.equal(await p.locator('.fame-board ol li').count(), 5)
  await open('dossier-rival.3')
  assert.match(await p.locator('.fame-challenge').innerText(), /Двойной эфир/i)
  await p.keyboard.press('Escape')
  assert.ok(await act('career').isVisible())
  await open('config')
  await p.selectOption('[data-opt=quality]', '0')
  await p.keyboard.press('Escape')
  await open('profiles')
  const [dialog] = await Promise.all([p.waitForEvent('filechooser'), open('profile.import-1')])
  await dialog.setFiles(fixture)
  await open('profile.confirm')
  await p.reload()
  await open('dossier')
  assert.equal(await p.locator('.fame-own strong').innerText(), '0')
  assert.ok((await act('dossier-car.0').isVisible()) && (await act('dossier-car.3').isVisible()))
  await open('dossier-car.0')
  assert.match(await p.locator('.fame-own').innerText(), /Sora R/i)
  await open('dossier-rival.1')
  assert.match(await p.locator('.fame-challenge').innerText(), /Зелёный коридор/i)
  await open('dossier-back')
  assert.equal(
    await p.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1.2')).car),
    old.car,
    'inspecting another car never equips it',
  )
  await open('free')
  await p.locator('.hud').waitFor()
  await p.keyboard.press('Escape')
  await open('map')
  await p.locator('#street-map').waitFor()
  await open('dossier')
  await open('dossier-rival.2')
  assert.match(await p.locator('.fame-challenge').innerText(), /Два почерка/i)
  await p.keyboard.press('Escape')
  await p.locator('#street-map').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('.hud').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'PASS Production home → 4-leader dossier → back; old save imported through UI; two car dossiers, no equip or credit change; drive → pause → map → personal challenge → map → drive. No dev hook or page errors.',
  )
} finally {
  await browser?.close()
  await server.httpServer.close()
}
