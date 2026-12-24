import {confirmFirstCareer} from './driver-entry.mjs'
// Non-recording integration pass. Use isolated profiles and a separate
// directory id. No screenshots, downloads or changes to an existing save.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const web = await createServer({ server: { host: '127.0.0.1', port: 5211, strictPort: true } })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
const errors = []
async function tab() {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  p.setDefaultTimeout(22000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message.slice(0, 355))
  })
  p.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|WebGL: INVALID|Framebuffer is incomplete/i.test(m.text())) {
      const text = m.text().slice(-420)
      if (!errors.includes(text)) console.error(text)
      errors.push(text)
    }
  })
  p.on('download', () => errors.push('unexpected download'))
  await p.goto('http://127.0.0.1:5211/?qa')
  return p
}
const act = (k) => '[data-act="' + k + '"]'
const click = (p, k) =>
  p
    .locator((k.startsWith('sector.') ? '.territories ' : '') + act(k))
    .first()
    .click()
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1')))
async function gameplay() {
  const p = await tab()
  const go = (k) => click(p, k),
    key = (k) => p.keyboard.press(k)
  await go('garage')
  await go('tab.style')
  await go('stylegroup.designs')
  await p.fill('#registration', 'liёра731')
  assert.equal(await p.inputValue('#registration'), 'LIЁРА731')
  await go('apply')
  assert.equal((await saved(p)).cars[0].plate, 'LIЁРА731')
  await go('photomode')
  await go('photo.driver')
  await p.waitForFunction(() => nightTest.view.photoReady && nightTest.photo.camera.cabin)
  await go('photo.exit')
  assert.equal(await p.inputValue('#registration'), 'LIЁРА731')
  await go('home')
  await p.reload()
  await go('career')
  await confirmFirstCareer(p)
  await p.waitForSelector('.hud')
  await p.waitForSelector('#incoming')
  assert.equal(await p.locator('#street-map').count(), 0)
  await key('t')
  await p.waitForSelector('.handset')
  await go('acceptsms')
  await p.waitForFunction(() => nightTest.roam?.destination?.label === 'Первая смена')
  await key('m')
  await p.waitForSelector('#street-map')
  assert.equal(await p.locator('.spot').count(), 39)
  assert.equal(await p.locator('.territories button').count(), 4)
  for (const [kind, count] of Object.entries({ drift: 5, drag: 4, checkpoint: 4, sprint: 7, circuit: 7 })) {
    await p.selectOption('.race-filter', kind)
    assert.equal(await p.locator('.spot').count(), count)
    assert.equal(await p.locator('.stage-choices button').count(), count)
    assert.ok(
      await p.evaluate(async (k) => {
        const { events } = await import('/shared/race.ts')
        const { places } = await import('/src/world/venues.ts')
        return [...document.querySelectorAll('.spot')].every(
          (p) => events[places[Number(p.dataset.place)].id].kind === k,
        )
      }, kind),
    )
  }
  await p.selectOption('.race-filter', '')
  assert.equal(await p.locator('.spot').count(), 39)
  await go('sector.1')
  assert.ok(await p.isDisabled(act('route')))
  await go('sector.0')
  await go('event.12')
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [844, 390],
    [360, 640],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height })
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const bad = await p.evaluate(() => {
      const box = (sel) => document.querySelector(sel).getBoundingClientRect()
      const parent = box('.street-chart'),
        pins = [...document.querySelectorAll('.spot')].map((el) => el.getBoundingClientRect())
      const outside = pins.filter(
        (r) =>
          !r.width ||
          r.x < parent.x - 2 ||
          r.y < parent.y - 2 ||
          r.right > parent.right + 2 ||
          r.bottom > parent.bottom + 2,
      ).length
      const blocked = pins.filter(
        (r) => !document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.spot'),
      ).length
      const el = document.querySelector('.explorer')
      const conflicts = pins.flatMap((a, i) =>
        pins.slice(0, i).filter((b) => Math.hypot(b.x - a.x, b.y - a.y) < a.width * 0.85),
      ).length
      return [
        Math.max(0, el.scrollWidth - el.clientWidth),
        outside,
        conflicts,
        blocked,
        box('.route-dock').bottom > innerHeight + 1,
      ]
    })
    assert.deepEqual(bad, [0, 0, 0, 0, false], 'map fit ' + width + '×' + height + ' ' + JSON.stringify(bad))
  }
  assert.equal(await p.locator('.district-name:visible').count(), 4)
  await p.locator('[data-scale="start"]').click()
  await p.locator('[data-scale="reset"]').click()
  await go('route')
  await p.waitForFunction(
    () => nightTest.roam?.destination?.id === 12 && nightTest.roam.gps.guide.remaining > 550,
  )
  assert.equal(await p.evaluate(() => nightTest.session.player.build.plate), 'LIЁРА731')
  await p.evaluate(async () => {
    const { starts } = await import('/src/world/venues.ts')
    const g = nightTest
    g.session.player.reset(starts[12].point)
    g.view.snap(g.session.player)
  })
  await p.waitForFunction(() => nightTest.roam.pending?.id === 12)
  await key('p')
  await p.waitForSelector('.photo-mode')
  const frozen = () =>
    p.evaluate(() => [
      nightTest.session.time,
      nightTest.session.player.x,
      nightTest.view.clock,
      nightTest.roam.now,
    ])
  const before = await frozen()
  await go('photo.free')
  await p.locator('[data-level=depth]').fill('0.65')
  await p.keyboard.down('w')
  await p.waitForFunction(
    () =>
      nightTest.view.photoReady &&
      nightTest.photo.camera.depth > 0.5 &&
      nightTest.view.lens.passes[0].inputTexture?.depthStencilTexture != null,
  )
  await p.keyboard.up('w')
  await go('photo.light')
  await go('photo.noir')
  await go('photo.frame')
  await go('photo.ratio3')
  await go('photo.grid')
  await key('h')
  await p.waitForSelector('.photo-mode.clean')
  await key('h')
  assert.deepEqual(await frozen(), before)
  assert.ok(
    await p.evaluate(
      () => nightTest.photo.camera.grade.saturation === 0 && nightTest.view.engine._gl.getError() === 0,
    ),
  )
  await key('Escape')
  await p.waitForFunction(
    () =>
      nightTest.session.time > nightTest.roam.now - 0.001 &&
      !nightTest.photo &&
      nightTest.state === 'driving',
  )
  await key('e')
  await p.waitForFunction(() => nightTest.session?.run?.event.title === 'Береговой огонь')
  await key('p')
  await p.waitForSelector('.photo-mode')
  await go('photo.rear')
  await go('photo.exit')
  await key('Escape')
  await go('cruise')
  await p.waitForFunction(() => nightTest.roam && nightTest.state === 'driving')
  await key('m')
  await go('sector.0')
  await go('event.0')
  await go('run.0')
  await p.waitForFunction(() => nightTest.session?.run?.event.title === 'Первая смена')
  const race = () =>
    p.evaluate(async () => {
      const { autopilot } = await import('/shared/race.ts')
      const s = nightTest.session
      for (let k = 0; k < 18000 && !s.run.done; k++) s.tick(autopilot(s.player, s.run, 3, 1.065))
    })
  await race()
  await p.waitForSelector('.claim-award')
  assert.ok((await saved(p)).wins.includes(0))
  await go('cruise')
  await p.waitForFunction(() => nightTest.roam && nightTest.session.player.x > 300)
  await key('m')
  await go('event.12')
  await go('run.12')
  await p.waitForFunction(
    () => nightTest.state === 'driving' && nightTest.session?.run?.event.title === 'Береговой огонь',
  )
  await race()
  await p.waitForSelector('.claim-award')
  assert.deepEqual((await saved(p)).wins, [0, 12])
  assert.match(await p.locator('.claim-award').innerText(), /Победы 2\/6/)
  await go('career')
  await confirmFirstCareer(p)
  await p.waitForSelector('#street-map')
  assert.equal(await p.locator('[data-act="crown.0"]').count(), 0)
  assert.equal(await p.isDisabled(act('route')), false)
  await go('radio')
  await go('career')
  await confirmFirstCareer(p)
  await p.waitForSelector('#street-map')
  await p.close()
  console.log(
    'Registration, 39 starts at 5 viewport sizes, GPS, photo controls, two wins counted without premature territory transfer and city return',
  )
}
async function rooms() {
  const host = await tab(),
    guest = await tab()
  for (const p of [host, guest]) {
    await click(p, 'net')
    await click(p, 'direct')
  }
  await click(guest, 'discover')
  await guest.waitForFunction(() => document.querySelector('#room-hint').textContent.includes('нет открытых'))
  await click(host, 'create')
  const code = await host.locator('code').innerText()
  await host.waitForFunction(() => document.querySelector('.publication')?.textContent.includes('видна'))
  await guest.waitForSelector(act('room.' + code))
  // Two more rooms on separate PeerJS clients. Only the public one should
  // reach the directory, including when the first owner leaves the lobby.
  const spare = await tab()
  const ids = await spare.evaluate(async () => {
    const { open } = await import('/src/multiplayer/direct.ts')
    const clients = []
    const ids = []
    for (const listed of [true, false]) {
      const peer = await open(
        {
          server: '',
          code: '',
          event: 12,
          model: 7,
          plate: 'НИГХТ15',
          publish: listed ? () => {} : undefined,
        },
        {
          receive(code, _self, notice) {
            if (!ids.includes(code)) ids.push(code)
            // Raw transport fixture has no graphics. Confirm its headless seat
            // when the real room begins preparing, not when the lobby is ready.
            if (notice.type === 'start') queueMicrotask(() => peer.loaded())
          },
          disconnected() {},
          recovering() {},
        },
      )
      clients.push(peer)
    }
    window.aux = clients
    return ids
  })
  const [publicId, privateId] = ids
  assert.ok(publicId && privateId && publicId !== privateId)
  await guest.waitForSelector(act('room.' + publicId), { timeout: 27000 })
  assert.equal(await guest.locator(act('room.' + privateId)).count(), 0)
  await click(host, 'home')
  await guest.waitForSelector(act('room.' + code), { state: 'detached' })
  await guest.waitForSelector(act('room.' + publicId), { timeout: 35000 })
  await click(host, 'net')
  await click(host, 'discover')
  await host.waitForSelector(act('room.' + publicId))
  await click(guest, 'room.' + publicId)
  assert.equal(await guest.locator('code').innerText(), publicId)
  await host.waitForFunction(() => document.querySelector('.public-room span')?.textContent.includes('2 / 6'))
  await click(guest, 'ready')
  await host.waitForFunction(() =>
    document.querySelector('.public-room span')?.textContent.includes('Готовы 1'),
  )
  await spare.evaluate(() => window.aux[0].ready())
  await guest.waitForSelector('.hud')
  await host.waitForSelector(act('room.' + publicId), { state: 'detached' })
  const builds = await guest.evaluate(() => nightTest.session.cars.map((c) => c.build.plate))
  assert.ok(builds.includes('НИГХТ15'))
  await guest.keyboard.press('p')
  assert.equal(await guest.locator('.photo-mode').count(), 0)
  await guest.keyboard.press('Escape')
  await spare.evaluate(() => window.aux.forEach((c) => c.close()))
  await Promise.all([host.close(), guest.close(), spare.close()])
  console.log('Public listings, private room, ownership transfer, join from list and plate in network grid')
}
try {
  await web.listen()
  if (!process.argv.includes('--rooms')) await gameplay()
  if (!process.argv.includes('--solo')) await rooms()
  assert.deepEqual([...new Set(errors)], [])
} finally {
  await browser.close()
  await web.close()
}
