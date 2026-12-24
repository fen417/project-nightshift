// CPU microbenchmark for the same 6,000 deterministic queries on a short and long course.
// Use the same script and Node version against both checkouts. Not an FPS measurement.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const root = resolve(process.argv[2] ?? '.')
const load = (file: string) => import(pathToFileURL(resolve(root, 'shared', file + '.ts')).href)
const { roads, random } = (await load('roads')) as typeof import('../shared/roads')
const { events } = (await load('race')) as typeof import('../shared/race')
const results = []
for (const route of [roads[0], events[31].route!]) {
  const rng = random(147)
  const probes = Array.from({ length: 6000 }, (_, i) =>
    route.at((23 + i * 0.45) % route.length, (rng() - 0.5) * 5),
  )
  const wall: number[] = [],
    cpu: number[] = []
  let fingerprint = 0
  for (let trial = 0; trial < 8; trial++) {
    const start = performance.now(),
      thread = process.threadCpuUsage()
    let sum = 0
    for (const p of probes) {
      const loc = route.nearest(p)
      sum += Math.round(loc.s * 1e4) + Math.round(loc.lane * 1e4)
    }
    const elapsed = performance.now() - start,
      used = process.threadCpuUsage(thread)
    if (trial) {
      wall.push(elapsed)
      cpu.push((used.user + used.system) / 1000)
    }
    fingerprint = sum
  }
  wall.sort((a, b) => a - b)
  cpu.sort((a, b) => a - b)
  results.push({
    samples: route.samples.length,
    queries: probes.length,
    medianWallMs: +wall[3].toFixed(3),
    medianThreadCpuMs: cpu[3],
    fingerprint,
  })
}
console.log(JSON.stringify(results))
