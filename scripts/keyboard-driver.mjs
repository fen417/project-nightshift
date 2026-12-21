import assert from 'node:assert/strict'

export async function driveKeyboard(page, timeout = 75000) {
  const held = new Set()
  const input = async (keys) => {
    for (const old of held)
      if (!keys.includes(old)) {
        await page.keyboard.up(old)
        held.delete(old)
      }
    for (const k of keys)
      if (!held.has(k)) {
        await page.keyboard.down(k)
        held.add(k)
      }
  }
  await input('w')
  await page.waitForFunction(() => window.nightTest.session.player.speed > 7)
  // Driver reads development telemetry only. All user commands go through the keyboard.
  let gate = -1,
    last = 0,
    low = 0,
    turns = 0,
    brake = 0,
    previous = 0,
    dither = 0
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const { t, done, speed, aim, gas, stop, g, dist, rank, impacts, progress } = await page.evaluate(
      async () => {
        const { autopilot } = await import('/shared/race.ts')
        const { session: s } = window.nightTest
        const r = s.run,
          c = s.player
        const target = autopilot(c, r, 3, r.event.kind === 'duel' ? 1.12 : 1)
        return {
          t: s.time,
          done: r.done,
          speed: c.speed,
          aim: target.steer,
          gas: target.gas,
          stop: target.brake,
          g: r.gate,
          dist: r.route.nearest(c).d,
          rank: r.position,
          impacts: r.hits,
          progress: r.progress,
        }
      },
    )
    if (g !== gate) {
      gate = g
      console.log(g, t.toFixed(2), Math.round(speed * 3.6), dist.toFixed(1), rank, impacts)
    }
    if (done) break
    low = speed < 1 ? low + t - last : 0
    if (low > 1.6) {
      await page.keyboard.press('r')
      low = 0
    }
    const acc = gas > 0.13 ? 'w' : stop > 0.16 ? 's' : ''
    if (previous * aim < 0) dither = 0
    dither += aim
    const steer = dither > 0.48 ? 'd' : dither < -0.48 ? 'a' : ''
    dither -= steer === 'd' ? 1 : steer === 'a' ? -1 : 0
    previous = aim
    if (steer) turns++
    if (acc === 's') brake++
    await input(acc + steer)
    last = t
    await page.waitForTimeout(56)
  }
  await input('')
  console.log('keys active', turns, brake)
  await page.waitForSelector('.results', { timeout: 3500 })

  assert.ok(turns > 10 && brake > 1)
}
