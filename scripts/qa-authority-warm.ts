// Run fresh processes separately: node --import tsx scripts/qa-authority-warm.ts [--warm]
// Compare CPU first four steps and deterministic 15-second trajectory digest.
import R from '#rapier'
import { warmAuthorityPhysics } from '../shared/authorityWarmup'
import { idle } from '../shared/physics'
import { autopilot } from '../shared/race'
import { RaceHost } from '../shared/host'
import { createHash } from 'node:crypto'
await R.init()
const h = new RaceHost(0, () => {}, 147)
const ids = ['a', 'b', 'c', 'd']
ids.forEach((id, i) => h.join(id, [7, 9, 8, 0][i]))
h.setBots('a', 2)
ids.forEach((id) => h.toggle(id))
const start = performance.now(),
  cpu = process.threadCpuUsage()
if (process.argv.includes('--warm') && !warmAuthorityPhysics()) throw Error('prewarm failed')
const used = process.threadCpuUsage(cpu)
const warmCPU = (used.user + used.system) / 1000
const warmMs = performance.now() - start
// Timing harness only: manually release both trials so the automatic loaded()
// hook does not warm the cold control. No production bypass exists.
h.loading = false
let first = -1
const hash = createHash('sha256')
for (let n = 0; n < 475; n++) {
  const s = h.game!
  ids.forEach((id, i) =>
    h.drive(id, {
      ...(s.countdown ? idle : autopilot(s.cars[i], s.runs[i], i % 3, 1)),
      seq: n,
      sent: n * 40,
    }),
  )
  const running = s.countdown === 0,
    t = process.threadCpuUsage()
  h.advance(0.04)
  if (running && first < 0) {
    const u = process.threadCpuUsage(t)
    first = (u.user + u.system) / 1000
  }
  if (running)
    hash.update(
      JSON.stringify(
        s.cars.slice(0, s.runs.length).map((c) => [c.x, c.z, c.yaw, c.speed, c.y, c.pitch, c.roll]),
      ),
    )
}
h.dispose()
console.log(
  JSON.stringify({
    warm: process.argv.includes('--warm'),
    warmMs,
    warmCPU,
    first,
    trace: hash.digest('hex'),
  }),
)
