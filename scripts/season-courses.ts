// Course IDs and stock environment preserved across this content update.
import { roads, roadNames } from '../shared/roads'
import { events, districts } from '../shared/race'
import { venues, networkVersion, courseVersion, maxRaceEntrants } from '../shared/network'
export function coursesFixture() {
  return {
    seats: maxRaceEntrants,
    venues,
    networkVersion,
    courseVersion,
    districts: districts.map((d) => d.name),
    roads: roads.map((r, i) => [roadNames[i], Math.round(r.length * 100), Math.round(r.halfWidth * 100)]),
    // New career-only encounters may exist separately. The original 32 IDs and closed roads must survive.
    events: events
      .slice(0, 32)
      .map((e) => [
        e.title,
        e.kind,
        e.area,
        Math.round(e.start * 100),
        Math.round(e.length * 100),
        e.laps || 1,
      ]),
  }
}
