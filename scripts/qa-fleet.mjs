import { browseModel } from './driver-entry.mjs'
// Inspect the real GLB and lens output, then buy and drive each starter in a
// separate browser context. No user saves or generated marketing renders.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = process.env.CAPTURES
if (dir) await mkdir(dir, { recursive: true })
const vite = await createServer({ server: { host: '127.0.0.1', port: 5208, strictPort: true } })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
const errors = []
async function open() {
  const p = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('built-in vehicle LOD')) errors.push(m.text().slice(-250))
  })
  await p.goto('http://127.0.0.1:5208/?qa')
  const click = (key) => p.click('[data-act="' + key + '"]', { timeout: 12000 })
  const ready = async () => {
    await p.waitForFunction(
      () => window.nightTest?.view?.vehicles?.[0]?.exterior?.body.isReady(true),
      undefined,
      { timeout: 12000 },
    )
    await p.evaluate(async () => {
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
    })
  }
  const capture = async (name, ui = false) => {
    if (!dir) return
    const style = ui
      ? null
      : await p.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' })
    await p.screenshot({ path: join(dir, name + '.jpg'), quality: 96 })
    await style?.evaluate((s) => s.remove())
  }
  return { p, click, ready, capture }
}
try {
  await vite.listen()
  const { p, click, ready, capture } = await open()
  await click('garage')
  await ready()
  const models = await p.evaluate(async () => (await import('/shared/catalog.ts')).models)
  const rows = []
  for (const [id, m] of models.entries()) {
    await browseModel(p,id)
    await ready()
    if (id === 7) await capture('shop', true)
    await click('inspect')
    await p.evaluate((shape) => {
      const v = nightTest.view
      v.inspectAngle()
      v.elevation = 1.235
      v.zoom =
        shape === 'yarix'
          ? 6.14
          : shape === 'fastback' || shape === 'suv'
            ? 7.21
            : shape === 'hatch'
              ? 6.2
              : 6.79
      v.orbit = -2.39
    }, m.shape)
    await ready()
    const data = await p.evaluate(() => {
      const { view, session } = nightTest
      const car = view.vehicles[0],
        body = car.exterior.body
      return {
        name: session.player.spec.name,
        faces: body.getTotalIndices() / 3,
        active: body.isEnabled(),
        glass: car.exterior.glass.isEnabled(),
      }
    })
    assert.equal(data.name, m.name)
    assert.ok(data.faces > 30000 && data.active && data.glass)
    rows.push(data)
    await capture(m.shape + '-front')
    await p.evaluate(() => {
      nightTest.view.orbit = -0.819
      nightTest.view.elevation = 1.42
    })
    await ready()
    await capture(m.shape + '-rear')
    await click('light')
    await p.evaluate(() => {
      nightTest.view.orbit = -1.61
      nightTest.view.elevation = 1.021
    })
    await ready()
    await capture(m.shape + '-side')
    await click('light')
    await click('angle.cabin')
    await ready()
    assert.equal(await p.evaluate(() => nightTest.view.vehicles[0].exterior.glass.isEnabled()), false)
    await capture(m.shape + '-cabin')
    await click('angle.seats')
    await ready()
    const pose = () =>
      p.evaluate(() => {
        const v = nightTest.view
        return [
          v.inspection?.key,
          v.camera.rotation.y,
          v.camera.fov,
          v.vehicles[0].exterior.glass.isEnabled(),
          !!v.vehicles[0].driver,
        ]
      })
    const initial = await pose()
    assert.equal(initial[0], 'seats')
    assert.deepEqual(initial.slice(3), [false, false])
    await capture(m.shape + '-seats')
    if (id === 7) {
      await p.mouse.move(820, 442)
      await p.mouse.down()
      await p.mouse.move(942, 502, { steps: 4 })
      await p.mouse.up()
      await p.mouse.wheel(0, -352)
      await ready()
      const close = await pose()
      assert.equal(close[0], 'seats')
      assert.notEqual(close[1], initial[1])
      assert.ok(close[2] < initial[2])
      await click('angle.cabin')
      await ready()
      assert.equal((await pose())[0], 'cabin')
    }
    await click('angle.front')
    await click('inspect')
    if (id === 7) {
      await p.setViewportSize({ width: 390, height: 844 })
      await ready()
      await capture('phone', true)
      assert.ok(
        await p.evaluate(() =>
          [...document.querySelectorAll('.garage-camera button,.garage-choices button')].every(
            (b) => b.getBoundingClientRect().left >= 0 && b.getBoundingClientRect().right <= innerWidth,
          ),
        ),
      )
      for (const [width, height] of [
        [320, 640],
        [390, 844],
        [661, 370],
        [768, 506],
        [844, 390],
        [1024, 720],
      ]) {
        await p.setViewportSize({ width, height })
        await click('angle.cabin')
        await ready()
        const issues = await p.evaluate(() => {
          const box = document.querySelector('.garage-camera').getBoundingClientRect()
          const shop = document.querySelector('.shop').getBoundingClientRect()
          return [
            box.left < 0,
            box.right > innerWidth,
            innerWidth <= 660 ? shop.top < box.bottom : shop.right > box.left,
          ]
        })
        assert.deepEqual(issues, [false, false, false], 'camera controls at ' + width)
        if (width === 390) await capture('phone-cabin', true)
        await click('angle.seats')
        if (width === 661) await capture('landscape-seats', true)
      }
      await click('angle.front')
      await p.setViewportSize({ width: 1600, height: 900 })
    }
  }
  console.table(rows)
  if (process.argv.includes('--fit')) {
    await click('inspect')
    for (const [id, m] of models.entries()) {
      const spec = await p.evaluate(async (id) => {
        const { stock, models, wheelRadius, dimensions } = await import('/shared/catalog.ts')
        const { variants } = await import('/shared/customization.ts')
        const { chassis } = await import('/shared/vehicle/chassis.ts')
        const { shape } = models[id]
        const build = stock(id)
        for (const key of [
          'hood',
          'wing',
          'body',
          'skirts',
          'front',
          'rear',
          'height',
          'vinyl',
          'rims',
          'compound',
        ])
          build[key] = variants(id, key) - 1
        build.mods.tires = 3
        nightTest.preview(build)
        const v = nightTest.view
        v.inspectAngle()
        v.zoom = shape === 'yarix' ? 5.97 : 7.04
        v.elevation = 1.071
        return {
          steer: 0.585 * chassis[shape].steering,
          radius: wheelRadius(shape),
          sx: dimensions[shape][0],
        }
      }, id)
      for (const dir of [-1, 1]) {
        await p.evaluate(
          ({ dir, steer }) => {
            const c = nightTest.session.player
            c.freeRoll(0.91, dir * steer)
            c.braking = true
            nightTest.view.orbit = dir === 1 ? -2.377 : -1.823
          },
          { dir, steer: spec.steer },
        )
        await ready()
        const hubs = await p.evaluate(() => {
          const v = nightTest.view.vehicles[0]
          return v.rolling.wheels.map((w) => {
            // The tyre is revolved around X. Any shear or different Y and
            // Z lengths here turns a steered wheel into an ellipse.
            const m = w.getWorldMatrix().m
            const axis = (a) => Math.hypot(m[a], m[a + 1], m[a + 2])
            const dot = (a, b) => m[a] * m[b] + m[a + 1] * m[b + 1] + m[a + 2] * m[b + 2]
            return {
              x: axis(0),
              y: axis(4),
              z: axis(8),
              skew: Math.max(Math.abs(dot(0, 4)), Math.abs(dot(0, 8)), Math.abs(dot(4, 8))),
              yaw: w.parent.rotation.y,
            }
          })
        })
        assert.equal(hubs.length, 4)
        for (const [i, w] of hubs.entries()) {
          assert.ok(w.skew < 1e-5 && Math.abs(w.x - spec.sx) < 1e-5, m.name + ' axle')
          assert.ok(
            Math.abs(w.y - w.z) < 1e-5 && Math.abs(w.z * 0.34 - spec.radius) < 1e-5,
            m.name + ' radius',
          )
          assert.ok(i < 2 ? w.yaw * dir > 0.36 : w.yaw === 0, m.name + ' steering')
        }
        await capture(m.shape + (dir === 1 ? '-kit-right' : '-kit-left'))
      }
    }
    console.log(models.length, 'lowered cars passed left and right steering checks')
  }
  await p.close()
  for (const id of [7, 8, 9]) {
    const { p, click, ready, capture } = await open()
    await click('garage')
    await click('model.' + id)
    await ready()
    if (id !== 7) await click('buy') // The new guest already owns Yarix.
    await click('tab.style')
    await click('kit.1')
    await click('apply')
    await ready()
    await p.reload()
    await click('free')
    await p.waitForSelector('.hud')
    await ready()
    const car = await p.evaluate(() => nightTest.session.player.build)
    assert.equal(car.id, id)
    assert.equal(car.front, 1)
    await p.keyboard.down('w')
    await p.waitForFunction(() => nightTest.session.player.speed > 6, undefined, { timeout: 14000 })
    await capture(models[id].shape + '-drive', true)
    await p.keyboard.up('w')
    await p.keyboard.press('c')
    await p.waitForFunction(() => nightTest.view.cameraIndex === 1)
    await ready()
    await capture(models[id].shape + '-road', true)
    if (id === 9) {
      const result = await p.evaluate(async () => {
        const { settings } = await import('/src/settings.ts')
        const g = nightTest
        g.suspend()
        const { session: s, view: v } = g
        const frame = async () => {
          await new Promise(requestAnimationFrame)
          v.render(1 / 60, s.cars, s.weather)
        }
        settings.quality = 3
        const sequence = []
        const index = s.cars.findIndex((c) => c.build.id === 7 && c.body.isEnabled())
        if (index < 0) throw Error('Missing enabled city hatchback')
        const t = s.cars[index],
          car = v.vehicles[index]
        const here = async (d) => {
          s.player.reset({ x: t.x, z: t.z + d, yaw: Math.PI })
          await frame()
        }
        await here(7)
        for (let j = 0; !car.exterior && j < 110; j++) await frame()
        if (!car.exterior) throw Error('Missing traffic GLB')
        const old = car.exterior.body
        for (const dist of [7, 30, 38, 62, 72]) {
          await here(dist)
          sequence.push([!!car.exterior?.body.isEnabled(), car.body.isEnabled(), car.low.isEnabled()])
        }
        return {
          sequence,
          released:
            old.isDisposed() &&
            !v.mirror.renderList.includes(old) &&
            !v.rear.texture.renderList.includes(old),
        }
      })
      assert.deepEqual(result.sequence, [
        [true, false, false],
        [true, true, false],
        [false, true, false],
        [false, true, true],
        [false, false, true],
      ])
      assert.ok(result.released)
    }
    console.log(models[id].name, 'purchase, kit, reload, free drive, cockpit passed')
    await p.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await vite.close()
  if (errors.length) console.error(errors)
}
