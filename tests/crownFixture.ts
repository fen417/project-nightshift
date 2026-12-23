// Fast progression fixture for tests whose subject is ordinary events. Actual
// complete runs (loss, retry, win and replay) are exercised by qa-street-kings.
import { crownEvents } from '../shared/streetKings'
import { Run } from '../shared/race'
import type { Career } from '../src/career'
export function crowned(c: Career, area: number, won = true) {
  const r = new Run(crownEvents[area])
  r.done = true
  r.position = won ? 1 : 2
  r.time = 64
  return c.complete(r)
}
