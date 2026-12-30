import { models, type Build } from '../../shared/catalog'
import { trimOcclusion } from './trimOcclusion'
import { TrimBatch } from './keycaps'
import { RGB } from './geometry'
import { vertoSeats } from './vertoCabin'
import { volfSeats } from './volfCabin'
import { yarixSeats } from './yarixCabin'
import { ionSeats } from './ionCabin'
import { oriaSeats } from './oriaCabin'
import { seats } from './seats'
import { enclosure } from './cabinShell'
import { baseHeight } from './cabinLayout'
import { dashboard } from './dashboard'
import { tunnel } from './cockpitTrim'
import { steering } from './steering'
import { illumination } from './gauges'

// The exterior driving camera has its own opaque silhouette batch.
export function cabin(b: Build, doorRanges?: number[]) {
  const shape = models[b.id].shape,
    trim = RGB(illumination[shape]),
    raised = baseHeight[shape]
  const inside = new TrimBatch(false)
  if (shape === 'yarix') yarixSeats(inside)
  else if (shape === 'volf' || shape === 'kaddy') volfSeats(inside, shape === 'kaddy')
  else if (shape === 'verto') vertoSeats(inside)
  else if (shape === 'sport') ionSeats(inside)
  else if (shape === 'sedan') oriaSeats(inside)
  else seats(inside, shape, raised)
  enclosure(inside, shape, raised, trim, doorRanges)
  // Construct the dashboard in its own frame. Keep static parts in a single
  // batch and only move the wheel and hands during steering.
  const start = inside.pos.length
  dashboard(inside, shape, trim)
  tunnel(inside, shape, trim)
  for (let i = start + 1; i < inside.pos.length; i += 3) inside.pos[i] += raised
  trimOcclusion(inside, shape)
  return { inside, wheelIn: steering(shape, trim), raised }
}
