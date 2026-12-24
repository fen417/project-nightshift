// Fast progression fixture for tests whose subject is ordinary events. Actual
// complete runs (loss, retry, win and replay) are exercised by qa-street-kings.
import { crownEvents } from '../shared/streetKings'
import { events, finale, rivalCount, Run } from '../shared/race'
import type { Career } from '../src/career'
export function crowned(c: Career, area: number, won = true) {
  const r = new Run(crownEvents[area])
  r.careerRivals = 1
  r.done = true
  r.position = won ? 1 : 2
  r.time = 64
  return c.complete(r)
}

export const normalIds = (area: number) => events.flatMap((e,i) => i !== finale && !e.lumen && e.area === area ? [i] : [])
// The old numeric ID ordering remains stable for saves, not for career traversal.
export const careerOrder = [0,1,2,3].flatMap(area => normalIds(area)).concat(events.flatMap((e,i) => e.lumen ? [i] : []), finale)
export function qualifiedIds(area: number) {
  const all = normalIds(area), heads = all.filter(i => rivalCount(events[i]) > 0).slice(0,2)
  return heads.concat(all.filter(i => !heads.includes(i))).slice(0,6)
}
