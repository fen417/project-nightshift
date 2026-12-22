import { models, type Build } from '../../shared/catalog'
import { trimOcclusion } from './trimOcclusion'
import { TrimBatch } from './keycaps'
import { RGB } from './geometry'
import { seats } from './seats'
import { enclosure } from './cabinShell'
import { baseHeight } from './cabinLayout'
import { dashboard } from './dashboard'
import { tunnel } from './cockpitTrim'
import { steering } from './steering'
import { illumination } from './gauges'

export function cabin(b: Build) {
  const shape = models[b.id].shape,
    trim = RGB(illumination[shape]),
    raised = baseHeight[shape]
  const inside = new TrimBatch()
  seats(inside, shape, raised)
  enclosure(inside, shape, raised, trim)
  // Construct the dashboard in its own frame. Keep static parts in a single
  // batch and only move the wheel and hands during steering.
  const start = inside.pos.length
  dashboard(inside, shape, trim)
  tunnel(inside, shape, trim)
  for (let i = start + 1; i < inside.pos.length; i += 3) inside.pos[i] += raised
  trimOcclusion(inside, shape)
  return { inside, wheelIn: steering(shape, trim), raised }
}
