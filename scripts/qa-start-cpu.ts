// Simulation-only measurement. Run the same file against two checkouts with identical dependencies:
// node --import tsx scripts/qa-start-cpu.ts /path/to/checkout [eventId]
// Four input-producing seats and two authority-owned rivals; no sockets or rendered frames.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import R from '#rapier'

const root = resolve(process.argv[2] ?? '.')
const load = (path: string) => import(pathToFileURL(resolve(root, 'shared', path + '.ts')).href)
const now = () => performance.now()
const round = (n: number) => +n.toFixed(3)
const quantile = (sorted: number[], p: number) => round(sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)])
await R.init()
let start = now()
const { RaceHost } = (await load('host')) as typeof import('../shared/host')
const { autopilot } = (await load('race')) as typeof import('../shared/race')
const { idle } = (await load('physics')) as typeof import('../shared/physics')
const moduleMs = round(now() - start)
const event = Number(process.argv[3] ?? '0')
function run() {
  const samples: number[] = [],
    cpu: number[] = []
  const hash = createHash('sha256')
  const host = new RaceHost(event, () => {}, 147)
  const ids = ['a', 'b', 'c', 'd']
  try {
    ids.forEach((id, i) => assert.ok(host.join(id, [7, 9, 8, 0][i])))
    assert.ok(host.setBots('a', 2))
    start = now()
    ids.forEach((id) => host.toggle(id))
    const createGridMs = round(now() - start)
    ids.forEach((id) => assert.ok(host.loaded(id)))
    const s = host.game!
    const frames = 475 // 4 seconds countdown + 15 s driving. 4 × 10 ms physics steps per host call.
    const bodies = s.world.bodies.len()
    const colliders = s.world.colliders.len()
    for (let n = 0; n < frames; n++) {
      ids.forEach((id, i) => {
        const inp = s.countdown ? idle : autopilot(s.cars[i], s.runs[i], i % 3, 1)
        assert.ok(host.drive(id, { ...inp, seq: n, sent: n * 40 }))
      })
      const racing = s.countdown === 0
      const tick = now()
      const thread = process.threadCpuUsage()
      host.advance(0.04)
      if (racing) {
        const used = process.threadCpuUsage(thread)
        cpu.push((used.user + used.system) / 1000)
        samples.push(now() - tick)
        // Untimed parity check of six actual trajectories, scoring and contacts, not just final positions.
        hash.update(
          JSON.stringify(
            s.cars.slice(0,s.runs.length).map((c, i) => [
              c.x,
              c.y,
              c.z,
              c.yaw,
              c.speed,
              c.lateral,
              c.pitch,
              c.roll,
              c.gear,
              c.rpm,
              c.collision,
              c.resetSerial,
              s.runs[i].progress,
              s.runs[i].gate,
              s.runs[i].position,
              s.runs[i].hits,
              s.runs[i].done,
              s.runs[i].failed,
            ]),
          ),
        )
      }
    }
    assert.equal(samples.length, 375)
    assert.equal(s.time, 15)
    const firstDriveCpuMs = cpu[0]
    const totalCpuMs = round(cpu.reduce((a, b) => a + b, 0))
    cpu.sort((a, b) => a - b)
    samples.sort((a, b) => a - b)
    return {
      createGridMs,
      bodies,
      colliders,
      advances: samples.length,
      firstDriveCpuMs,
      totalCpuMs,
      p95CpuMs: quantile(cpu, 0.95),
      p99CpuMs: quantile(cpu, 0.99),
      p50Ms: quantile(samples, 0.5),
      p95Ms: quantile(samples, 0.95),
      p99Ms: quantile(samples, 0.99),
      worstMs: quantile(samples, 1),
      totalMs: round(samples.reduce((a, b) => a + b, 0)),
      trace: hash.digest('hex'),
    }
  } finally {
    host.dispose()
  }
}
const trials = Array.from({ length: Math.max(1, Number(process.argv[4] ?? 5)) }, run)
assert.ok(
  trials.every((t) => t.trace === trials[0].trace),
  'nondeterministic fixed inputs',
)
console.log(JSON.stringify({ event, moduleMs, node: process.version, trials }))
