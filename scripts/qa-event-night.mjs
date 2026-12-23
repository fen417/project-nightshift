// Production page and DOM/GL uniforms only. Does not read pixels, download, film or expose game state.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { confirmFirstCareer } from './driver-entry.mjs'
const web = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const url = web.resolvedUrls.local[0]
let browser
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: process.env.NS_SOFTWARE_GL
      ? ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : [],
  })
  for (const grade of process.env.QA_GRADE ? [Number(process.env.QA_GRADE)] : [0, 3]) {
    const ctx = await browser.newContext({ viewport: { width: 660, height: 410 } }),
      p = await ctx.newPage()
    p.setDefaultTimeout(120000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await p.addInitScript((grade) => {
      localStorage.setItem(
        'nightshift.settings',
        JSON.stringify({ quality: grade, adaptive: false, resolution: 8, renderPercent: 50 }),
      )
      const proto = WebGL2RenderingContext.prototype,
        lookup = proto.getUniformLocation,
        send = proto.uniform3f,
        eyes = new WeakSet()
      window.gridEyes = []
      proto.getUniformLocation = function (program, name) {
        const loc = lookup.call(this, program, name)
        if (loc && name === 'eye') eyes.add(loc)
        return loc
      }
      proto.uniform3f = function (loc, x, y, z) {
        if (
          loc &&
          eyes.has(loc) &&
          window.gridEyes.length < 200 &&
          document.querySelector('.grid-skip:not([hidden])')
        ) {
          const a = window.gridEyes.at(-1)
          if (!a || Math.hypot(x - a[0], y - a[1], z - a[2]) > 0.08) window.gridEyes.push([x, y, z])
        }
        return send.call(this, loc, x, y, z)
      }
    }, grade)
    const go = (act) =>
      p
        .locator('[data-act="' + act + '"]')
        .first()
        .click()
    await p.goto(url)
    assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
    console.log('night-stage', grade, 'boot')
    await go('career')
    await confirmFirstCareer(p)
    await p.waitForSelector('.hud')
    await go('map')
    await go('run.0')
    await p.waitForSelector('.grid-skip:visible')
    console.log('night-stage', grade, 'grid visible')
    // During the real countdown observe a moving external camera; Esc still pauses
    // and the game selection remains intact when the countdown continues.
    const capture = await p.waitForFunction(() => {
      const skip = document.querySelector('.grid-skip:not([hidden])')
      if (!skip || window.gridEyes.length < 2) return false
      const count = Number(document.querySelector('#signal')?.textContent)
      if (count < 1) return false
      skip.click()
      return { samples: window.gridEyes.length, count }
    })
    const { samples, count } = await capture.jsonValue()
    assert.ok(count >= 2, 'skip must not wait for the green light')
    console.log('night-stage', grade, 'skip', samples, count)
    await p.waitForFunction(() => document.querySelector('.grid-skip')?.hidden)
    if (grade === 3 && process.env.NS_SOFTWARE_GL) {
      // Software GL is not a hardware performance benchmark. Validate the real
      // Ultra grid/camera/skip here. Drive and repeat are exercised by the Low run.
      assert.deepEqual(errors, [])
      console.log(JSON.stringify({ grade, distinctGridSamples: samples, skippedAtCount: count }))
      await ctx.close()
      continue
    }
    await p.keyboard.press('Escape')
    await p.waitForSelector('[data-act=resume]')
    await go('resume')
    await p.waitForSelector('.hud')
    await p.keyboard.down('w')
    await p.waitForFunction(() => Number(document.querySelector('#speed')?.textContent) > 15)
    await p.keyboard.up('w')
    await p.keyboard.press('Escape')
    await p.waitForSelector('[data-act=retry]')
    await go('retry')
    await p.waitForSelector('.hud')
    await p.waitForFunction(
      () =>
        document.querySelector('.grid-skip')?.hidden &&
        document.querySelector('#signal')?.textContent === '2',
    )
    await p.keyboard.press('Escape')
    await p.waitForSelector('[data-act=resume]')
    assert.deepEqual(errors, [])
    console.log(
      JSON.stringify({
        grade,
        distinctGridSamples: samples,
        skippedAtCount: count,
        driveOK: true,
        shortRepeat: true,
      }),
    )
    await ctx.close()
  }
} finally {
  await browser?.close()
  await web.close()
}
