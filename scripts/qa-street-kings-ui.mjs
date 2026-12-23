// Real production entry, no dev hooks or screenshots. The fixture has two ordinary
// wins per district and three completed boss duels; unit/physics checks create these normally.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { registerDriver } from '../src/profiles/start.ts'
import { kings } from '../shared/streetKings.ts'
const host = await preview({
    preview: { host: '127.0.0.1', port: 5441, strictPort: true },
    logLevel: 'error',
  }),
  errors = []
let b
try {
  b = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-background-networking',
      ...(process.env.NS_SOFTWARE_GL
        ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        : []),
    ],
  })
  for (const [area, k] of kings.entries()) {
    const p = await b.newPage({ viewport: { width: 960, height: 640 } })
    const save = registerDriver('Проверка', 0, 9)
    save.wins = [
      [0, 1],
      [3, 4],
      [6, 7],
      [9, 10],
    ]
      .slice(0, area + 1)
      .flat()
    save.crowns = kings.slice(0, area).map((_, j) => ({ area: j, after: 2 * (j + 1), best: 50 }))
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(90000)
    await p.addInitScript((save) => {
      localStorage.setItem('nightshift.settings', JSON.stringify({ quality: 0, adaptive: false }))
      localStorage.setItem('nightshift.career-v1', JSON.stringify(save))
    }, save)
    await p.goto(host.resolvedUrls.local[0])
    const click = async (a) =>
      p
        .locator('[data-act="' + a + '"]')
        .first()
        .click()
    await click('career')
    await click('map')
    await click('sector.' + area)
    assert.ok((await p.locator('.king-card').innerText()).includes(k.reward))
    await click(area === 3 ? 'run.11' : 'crown.' + area)
    await p.locator('#position').waitFor()
    await p.waitForFunction(() => document.querySelector('#signal')?.textContent?.trim())
    console.log(
      JSON.stringify({
        area,
        intro: await p.locator('#advice').innerText(),
        role: await p.locator('#position').innerText(),
      }),
    )
    await click('pause')
    await p.getByRole('heading', { name: k.title, exact: true }).waitFor()
    await click('retry')
    await p.locator('#position').waitFor()
    await p.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await b?.close()
  await new Promise((done) => host.httpServer.close(done))
}
