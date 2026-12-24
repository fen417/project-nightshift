// Canonical content and representative stock-authority trace. Compare 0.23.4 vs 0.24.0.
// Build-only print; contains no browser hooks, credentials, or images. No hardware clocks.
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { coursesFixture } from './season-courses'
import { idle } from '../shared/physics'
import { autopilot } from '../shared/race'
export async function stockTrace() {
  await R.init()
  const ids = ['frozen-p1', 'frozen-p2']
  const host = new RaceHost(0, () => {}, 731)
  try {
    for (const [i, id] of ids.entries()) if (!host.join(id, i === 0 ? 7 : 8)) throw Error('missing seat')
    host.setBots(ids[0], 4)
    for (const id of ids) host.toggle(id)
    for (const id of ids) host.loaded(id)
    const s = host.game!
    const result: unknown[] = []
    for (let frame = 0; frame < 425; frame++) {
      for (const [seat, id] of ids.entries()) {
        const c = s.cars[seat],
          r = s.runs[seat]
        const u = s.countdown > 0 ? idle : autopilot(c, r, seat + 1, 1.12)
        host.drive(id, { ...u, seq: frame, sent: frame * 40 })
      }
      host.advance(0.04)
      if ([0, 124, 249, 424].includes(frame))
        result.push(
          s.cars.slice(0,s.runs.length).map((c, i) =>
            [host.lobby.racers[i].model, c.x, c.z, c.yaw, c.speed, s.runs[i].gate].map(
              (x) => Math.round(x * 1e4) / 1e4,
            ),
          ),
        )
    }
    return result
  } finally {
    host.dispose()
  }
}
if (process.argv.includes('--fixture'))
  console.log(JSON.stringify({ courses: coursesFixture(), net: await stockTrace() }))
