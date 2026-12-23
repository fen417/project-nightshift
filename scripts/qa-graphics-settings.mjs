import { confirmFirstCareer } from './driver-entry.mjs'
// Actual production game, storage and WebGL canvas; no dev hooks, recording or screenshots.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
const web = await preview({ preview: { host: '127.0.0.1', port: 5298, strictPort: true }, logLevel: 'error' })
let b
const errors = []
try {
  b = await chromium.launch({
    headless: true,
    channel: process.env.CHANNEL || 'chrome',
    args: ['--disable-background-networking'],
  })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })
  const p = await ctx.newPage()
  p.setDefaultTimeout(35000)
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  // Observe values submitted to the real graphics driver, not merely DOM/storage state.
  await p.addInitScript(()=>{
    const api=WebGL2RenderingContext.prototype, get=api.getUniformLocation, send=api.uniform1f, labels=new WeakMap()
    window.frameSettingsQA={}
    api.getUniformLocation=function(program,name){const loc=get.call(this,program,name);if(loc && ['roadTier','weatherTier','wetSSR'].includes(name))labels.set(loc,name);return loc}
    api.uniform1f=function(loc,v){if(loc && labels.has(loc))window.frameSettingsQA[labels.get(loc)]=v;return send.call(this,loc,v)}
  })
  await p.goto('http://127.0.0.1:5298/')
  const click = (a) =>
      p
        .locator('[data-act="' + a + '"]')
        .first()
        .click(),
    select = (k, v) => p.locator('[data-opt="' + k + '"]').selectOption(String(v)),
    detail = (k) => p.locator('[data-detail="' + k + '"]')
  const verify = async (w, h) => {
    await p.waitForFunction(
      ([w, h]) => {
        const c = document.querySelector('#game')
        return Math.abs(c.width - w) <= 1 && Math.abs(c.height - h) <= 1
      },
      [w, h],
    )
    const state = await p
      .locator('#game')
      .evaluate((c) => ({
        width: c.width,
        height: c.height,
        cssW: c.clientWidth,
        cssH: c.clientHeight,
        gl: c.getContext('webgl2')?.getError(),
      }))
    assert.equal(state.gl, 0)
    console.log('3D', state.width, state.height, 'CSS', state.cssW, state.cssH)
    return state
  }
  const pauseOptions = async () => {
    await p.locator('.hud').waitFor()
    await p.keyboard.press('Escape')
    await click('config')
  }
  await click('career')
  await confirmFirstCareer(p)
  await pauseOptions()
  await p.locator('summary').filter({ hasText: 'Детальные настройки' }).click()
  for (const q of [0, 1, 2, 3]) {
    await select('quality', q)
    assert.equal(await detail('environment').inputValue(), '' + q)
    assert.equal(await detail('ao').isChecked(), q >= 2)
  }
  await select('quality', 0)
  await detail('ssr').check()
  await detail('shadow').selectOption('2')
  await detail('asphalt').selectOption('2')
  assert.equal(await p.locator('[data-opt=quality]').inputValue(), '4')
  assert.equal(await detail('environment').inputValue(), '0')
  await select('quality', 2)
  await select('quality', 4)
  assert.equal(await detail('asphalt').inputValue(), '2')
  assert.equal(await detail('shadow').inputValue(), '2')
  await detail('fxaa').uncheck()
  await detail('bloom').check()
  await detail('ao').check()
  await detail('particles').selectOption('1')
  for (const [mode, w, h] of [
    [2, 960, 540],
    [3, 1280, 720],
    [4, 1600, 900],
    [5, 1920, 1080],
    [6, 2560, 1440],
    [7, 3840, 2160],
    [1, 1920, 1080],
  ]) {
    await select('resolution', mode)
    const s = await verify(w, h)
    assert.equal(s.cssW, 1280)
    assert.equal(s.cssH, 720)
    assert.equal(await p.locator('[data-opt=adaptive]').isDisabled(), true)
  }
  await select('resolution', 8)
  await p.locator('[data-opt=renderPercent]').fill('75')
  await verify(1440, 810)
  await p.keyboard.press('Escape')
  await click('resume')
  await p.locator('.hud').waitFor()
  await verify(1440, 810)
  await p.waitForFunction(()=>{const x=window.frameSettingsQA;return x.roadTier===2 && x.weatherTier===1 && x.wetSSR===1})
  console.log('Mixed custom values submitted to real WebGL shaders',await p.evaluate(()=>window.frameSettingsQA))
  await p.setViewportSize({ width: 1024, height: 768 })
  await verify(1152, 864)
  await p.reload()
  await click('career')
  await confirmFirstCareer(p)
  await pauseOptions()
  assert.equal(await p.locator('[data-opt=quality]').inputValue(), '4')
  assert.equal(await p.locator('[data-opt=resolution]').inputValue(), '8')
  assert.equal(await detail('fxaa').isChecked(), false)
  assert.equal(await detail('ssr').isChecked(), true)
  await verify(1152, 864)
  await select('resolution', 0)
  await select('quality', 0)
  assert.equal(await p.locator('[data-opt=adaptive]').isEnabled(), true)
  assert.deepEqual(errors, [])
  console.log(
    'Production graphics selections, real drawing buffer, legacy presets and persistent custom all passed',
  )
} finally {
  await b?.close()
  await new Promise((r) => web.httpServer.close(r))
}
