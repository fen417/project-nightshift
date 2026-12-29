import { areaOf, cityLink, northRoadStart, roads } from './roads'
import { isLumenRoad } from './lumen'
import { tunnelStart, tunnelEnd } from './shelter'

// The contact plinth can be wider than the upper mast. Dimensions are
// half-extents, matching the corresponding street and highway models.
const profiles = {
  avenue: { w: 0.135, d: 0.135, h: 1, mast: 0.0645, height: 8.2 },
  lane: { w: 0.135, d: 0.135, h: 1, mast: 0.0645, height: 5.5 },
  lantern: { w: 0.156, d: 0.156, h: 1.41, mast: 0.0815, height: 5.51 },
  port: { w: 0.195, d: 0.195, h: 2.05, mast: 0.1185, height: 13.05 },
  timber: { w: 0.1055, d: 0.11, h: 7.32, mast: 0.11, height: 7.32 },
  north: { w: 0.09, d: 0.09, h: 9.03, mast: 0.09, height: 9.03 },
  city: { w: 0.1605, d: 0.157, h: 1.57, mast: 0.102, height: 8.49 },
  coast: { w: 0.205, d: 0.205, h: 1.64, mast: 0.076, height: 5.72 },
  works: { w: 0.095, d: 0.095, h: 1.59, mast: 0.076, height: 8.8 },
  highway: { w: 0.076, d: 0.076, h: 8.34, mast: 0.076, height: 8.34 },
}
type Style = keyof typeof profiles
export interface StreetLamp {
  id: number
  style: Style
  profile: (typeof profiles)[Style]
}
export function lampAt(ri: number, s: number, side: number): StreetLamp | undefined {
  const road = roads[ri]
  let style: Style
  if (ri < 14 || isLumenRoad(ri) || cityLink(ri)) {
    if (ri === 0 && s >= tunnelStart && s <= tunnelEnd) return
    if (ri < 14 ? s % 32 : (s + (side > 0 ? 24 : 0)) % 64) return
    if (isLumenRoad(ri)) style = road.halfWidth >= 10 ? 'avenue' : 'lane'
    else if (ri === 5 || ri === 6 || ri === 11) style = 'lantern'
    else style = (['city', 'north', 'timber', 'port'] as const)[areaOf(ri, s)]
  } else {
    if (s < 34 || s > road.length - 34 || (ri === 16 && s >= 1600 && s < 3288)) return
    if (ri === 14) {
      if (side < 0 ? s % 24 : s % 48 !== 12) return
      style = 'coast'
    } else {
      const works = ri === 17 || ri === 20 || ri === 21
      const spacing = ri >= northRoadStart ? (road.speedLimit >= 80 ? 96 : 144) : works ? 48 : 64
      if (s % spacing !== (side > 0 ? 0 : spacing / 2)) return
      style = works ? 'works' : 'highway'
    }
  }
  // Independent of compact per-race object indices and title-screen order.
  const id = 1 + ri * 65536 + 2 * s + Number(side > 0)
  return { id, style, profile: profiles[style] }
}
