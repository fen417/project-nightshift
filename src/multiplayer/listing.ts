import { raceCapacity, venues } from '../../shared/network'
import { models } from '../../shared/catalog'
import { validCircuitLaps } from '../../shared/onlineCourses'

export type Listing = { code: string; event: number; model: number; players: number; ready: number; laps?: number }
export type Discovery = 'search' | 'online' | 'empty' | 'retry'
export type Report = (rows: Listing[], state: Discovery) => void

export function validListing(raw: unknown, pattern: RegExp): raw is Listing {
  const r = raw as Listing
  return (
    r != null &&
    typeof r.code === 'string' &&
    pattern.test(r.code) &&
    venues.includes(r.event) &&
    validCircuitLaps(r.event, r.laps) &&
    Number.isInteger(r.model) &&
    !!models[r.model] &&
    Number.isInteger(r.players) &&
    r.players >= 1 &&
    r.players <= raceCapacity(r.event) &&
    Number.isInteger(r.ready) &&
    r.ready >= 0 &&
    r.ready <= r.players
  )
}
