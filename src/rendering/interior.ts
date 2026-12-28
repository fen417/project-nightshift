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

function trim(b: Build, roadLod: boolean, doorRanges?: number[]) {
  const shape = models[b.id].shape,
    trim = RGB(illumination[shape]),
    raised = baseHeight[shape]
  const inside = new TrimBatch(roadLod)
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
  return { inside, raised, shape, trim }
}

// Full authored surfaces for cockpit, showroom and any close-up/cinematic shot.
export function cabin(b: Build, doorRanges?: number[]) {
  const { inside, raised, shape, trim: color } = trim(b, false, doorRanges)
  return { inside, wheelIn: steering(shape, color), raised }
}

// The exact same interior recipe at a road-camera spatial resolution.
export function roadCabin(b: Build) {
  return trim(b, true).inside
}

// Shortest distance to the visible near part of the cabin, not distance to
// the player's own car (which is always zero in racing). Hysteresis prevents
// oscillation as a chase camera follows an undulating road.
export function allowRoadCabin(
  chase: boolean,
  distance: number,
  height: number,
  fov: number,
  previous: boolean,
) {
  if (
    !chase ||
    !Number.isFinite(distance) ||
    distance < 5.5 ||
    !Number.isFinite(height) ||
    !(height > 0) ||
    !(fov > 0 && fov < Math.PI)
  )
    return false
  const pixelsPerMetre = height / (2 * Math.tan(fov / 2) * Math.max(1, distance - 1.4))
  return pixelsPerMetre <= (previous ? 120 : 105)
}
