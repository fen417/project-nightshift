import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { stock } from '../shared/catalog'
import { idle, step } from '../shared/physics'
import { events, rivalCount } from '../shared/race'
import { closest } from '../shared/roadGraph'
import { distance, roads } from '../shared/roads'
import { Session } from '../shared/session'
import { raceDriver } from './raceDriver'

export function benchmark(
  id: number,
  difficulty = 1,
  weather = 5,
  model = Math.min(6, events[id].area * 2),
  seed = 0,
) {
  const e = events[id]
  const s = new Session(stock(model), 'Balanced', weather, e, false, undefined, {
    difficulty,
    finishField: true,
    seed,
  })
  const cars = s.runs.map((r, i) => {
    const sectors = Array.from({ length: 3 }, () => ({ ticks: 0, sum: 0, peak: 0 }))
    return { sectors, offRoad: 0, passes: 0, boostTicks: 0, minCharge: 1, i, r }
  })
  const pairs = cars.flatMap(({ i }) =>
    cars.slice(i + 1).map(({ i: j }) => ({ i, j, leader: j, mark: 0, alongside: false })),
  )
  let near = 0,
    ticks = 0
  try {
    for (let frame = 0; frame < Math.max(15000, e.length * 10) && s.runs.some((r) => !r.done); frame++) {
      if (s.run!.stall > 2) s.reset()
      s.tick(s.run!.done ? idle : raceDriver(s.player, s.run!, frame))
      if (s.countdown > 0) continue
      if (!s.run!.done) {
        ticks++
        if (
          s.runs
            .slice(1)
            .some(
              (r, j) =>
                !r.failed &&
                Math.abs(r.progress - s.run!.progress) <= 30 &&
                distance(s.player, s.cars[j + 1]) <= 30,
            )
        )
          near++
      }
      for (const a of cars) {
        const { r, i } = a
        if (r.done) continue
        if (s.cars[i].nitroActive) a.boostTicks++
        a.minCharge = Math.min(a.minCharge, s.cars[i].nitroCharge)
        const v = s.cars[i].groundSpeed * 3.6
        const seg = a.sectors[Math.max(0, Math.min(2, Math.floor((3 * r.progress) / e.length)))]
        seg.sum += v
        seg.ticks++
        seg.peak = Math.max(seg.peak, v)
        if (frame % 10 === 0) {
          // A timing gate may be narrower than the current asphalt, and a
          // junction may be drivable on a second road. Measure the surface.
          const here = closest(s.cars[i])
          if (here.d > roads[here.ri].halfWidth) a.offRoad += step * 10
        }
      }
      // Count a change only after a whole car clears the other, excluding
      // contacts or resets between the two clear positions.
      for (const p of pairs) {
        const a = s.runs[p.i],
          b = s.runs[p.j]
        if (a.done || b.done) continue
        const incidents = a.hits + b.hits + a.resets + b.resets
        if (Math.abs(a.progress - b.progress) < 5) {
          if (distance(s.cars[p.i], s.cars[p.j]) < 10 && p.mark === incidents) p.alongside = true
          continue
        }
        const lead = a.progress > b.progress ? p.i : p.j
        if (lead !== p.leader && p.alongside && p.mark === incidents && Math.min(a.progress, b.progress) > 25)
          cars[lead].passes++
        p.alongside = false
        p.mark = incidents
        p.leader = lead
      }
    }
    return {
      id,
      difficulty,
      weather,
      model,
      seed,
      near30: +((100 * near) / Math.max(1, ticks)).toFixed(1),
      field: cars.map(({ r, i, sectors, passes, offRoad, boostTicks, minCharge }) => ({
        model: s.cars[i].build.id,
        time: r.time,
        gap: +(r.time - s.run!.time).toFixed(2),
        position: r.position,
        dnf: !r.done || r.failed,
        hits: r.hits,
        resets: r.resets,
        passes,
        boostSeconds: +(boostTicks * step).toFixed(2),
        minCharge: +minCharge.toFixed(3),
        alternate: r.alternate,
        offRoad: +offRoad.toFixed(1),
        drag: r.drag && {
          launch: r.drag.launch,
          perfect: r.drag.perfect,
          shifts: r.drag.shifts,
          failure: r.drag.failure,
        },
        kmh: sectors.map((q) => [Math.round(q.sum / Math.max(q.ticks, 1)), Math.round(q.peak)]),
      })),
    }
  } finally {
    s.dispose()
  }
}
async function main() {
  await R.init()
  const ids = process.argv
    .slice(2)
    .filter((v) => /^\d+$/.test(v))
    .map(Number)
  const full = process.argv.includes('--full')
  const matrix = ids.length
    ? ids
    : full
      ? events.flatMap((e, i) => (rivalCount(e) ? [i] : []))
      : [0, 12, 20, 9, 11, 16, 22, 25]
  const errors: string[] = []
  let rivalWins = 0,
    rivalPasses = 0
  let normalOpening = Infinity
  for (const id of matrix) {
    const row = benchmark(id)
    console.log(JSON.stringify(row))
    if (row.field[0].dnf && events[id].kind !== 'knockout') errors.push('player finish ' + id)
    if (id === 0) normalOpening = Math.min(...row.field.slice(1).map((r) => r.time))
    if (events[id].kind !== 'knockout' && row.field[0].position > 1) rivalWins++
    rivalPasses += row.field.slice(1).reduce((n, r) => n + r.passes, 0)
    if (row.field.some((r) => r.hits > 3)) errors.push('repeated impacts ' + id)
    if (events[id].kind !== 'knockout' && row.field.slice(1).some((r) => r.dnf || r.resets > 1))
      errors.push('finish ' + id)
    if (
      [0, 12, 20].includes(id) &&
      (row.near30 < 40 ||
        Math.min(...row.field.slice(1).map((r) => Math.abs(r.gap))) > row.field[0].time * 0.1)
    )
      errors.push('pace ' + id)
    if ([4, 23, 31].includes(id)) {
      if (row.near30 < (id === 31 ? 25 : 35)) errors.push('endurance proximity ' + id)
      if (!row.field.slice(1).some((r) => r.boostSeconds >= 1 && r.minCharge < 0.9))
        errors.push('no physical nitro use ' + id)
    }
    if (events[id].fork && !row.field.slice(1).some((r) => r.alternate && !r.dnf))
      errors.push('unused fork ' + id)
    if (events[id].kind === 'drag') {
      const d = row.field[1].drag!
      if (!d.launch || d.perfect < 3 || d.perfect < d.shifts * 0.8) errors.push('shifts ' + id)
    }
  }
  if (full) {
    if (!ids.length && (!rivalWins || !rivalPasses)) errors.push('no genuine AI wins or clean passes')
    // Same car, grid, weather, reference inputs: only the difficulty varies.
    if (Number.isFinite(normalOpening)) {
      const easy = benchmark(0, 0),
        expert = benchmark(0, 2)
      console.log(JSON.stringify(easy))
      console.log(JSON.stringify(expert))
      const firstBot = (row: ReturnType<typeof benchmark>) =>
        Math.min(...row.field.slice(1).map((r) => r.time))
      if (
        easy.field[0].position !== 1 ||
        firstBot(easy) < normalOpening + 1 ||
        expert.field[0].position === 1 ||
        firstBot(expert) > normalOpening - 1 ||
        [easy, expert].some((row) => row.field.some((r) => r.dnf || r.resets || r.hits > 2))
      )
        errors.push('difficulty: no distinct clean beginner and expert pace')
    }
    for (const [id, level, rain, model, seed] of [
      [0, 0, 0, 7, 13],
      [0, 0, 0, 1, 13],
      [0, 2, 3, 0, 23],
      [12, 1, 0, 2, 7],
      [20, 1, 3, 3, 83],
      [16, 1, 0, 7, 19],
      [22, 1, 3, 5, 67],
      [25, 1, 0, 3, 77],
      [17, 1, 0, 2, 41],
      [23, 1, 3, 4, 87],
    ]) {
      const row = benchmark(id, level, rain, model, seed)
      console.log(JSON.stringify(row))
      if (row.field.slice(1).some((r) => r.dnf || r.resets > 1)) errors.push('variant ' + id)
      if (
        id === 0 &&
        level === 0 &&
        model === 7 &&
        (row.field[0].position !== 1 || row.field[0].resets || row.field.slice(1).some((r) => r.gap < 1))
      )
        errors.push('stock starter must be viable on the boulevard')
    }
  }
  assert.deepEqual(errors, [])
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
