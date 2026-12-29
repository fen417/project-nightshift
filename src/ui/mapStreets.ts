// Road geometry for the HUD, dashboard and city atlas. Every physical street
// in this city is at road level; the overhead spans are scenery, not routes.
import { northRoadStart, roads, type Road } from '../../shared/roads'

type StreetGroup = { halfWidth: number; primary: boolean; forest: boolean; path: Path2D }
function groupStreets(network: readonly Road[]) {
  const groups = new Map<string, StreetGroup>()
  for (const [i, road] of network.entries()) {
    const forest = i >= northRoadStart
    const key = (i === 0 ? 'ring' : forest ? 'forest' : 'city') + road.halfWidth
    const group = groups.get(key) ?? { halfWidth: road.halfWidth, primary: i === 0, forest, path: new Path2D() }
    groups.set(key, group)
    const { path } = group
    const [first] = road.samples
    path.moveTo(first.x, first.z) // Never join the end of one street to the next.
    for (let i = 1; i < road.samples.length; i++) path.lineTo(road.samples[i].x, road.samples[i].z)
    if (road.loop) path.closePath()
  }
  return Array.from(groups.values())
}
let streets: StreetGroup[] | undefined
function stroke(g: CanvasRenderingContext2D, ink: string, factor: number, extra = 0, ringInk = ink, forestInk = ink, minimum = 0) {
  for (const { halfWidth, primary, path, forest } of (streets ??= groupStreets(roads))) {
    g.strokeStyle = primary ? ringInk : forest ? forestInk : ink
    g.lineWidth = Math.max(halfWidth * factor + extra, forest ? minimum : 0)
    g.stroke(path)
  }
}
// Paint a layer for the whole connected network before the next one. A
// curb can run around a T junction, but cannot close off one of its arms.
export function drawStreets(g: CanvasRenderingContext2D, atlasScale?: number) {
  g.lineJoin = 'round'
  g.lineCap = 'round'
  if (atlasScale !== undefined) {
    stroke(g, '#05091a', 1.54, 3 / atlasScale)
    stroke(g, '#7c8897', 1.38, 0, '#a1a8b6', '#b8cfc3', 1.85 / atlasScale)
    stroke(g, '#384456', 1.07, 0, '#445063', '#557574', 0.84 / atlasScale)
  } else {
    stroke(g, '#415770', 1.46, 0, '#415770', '#729185')
    stroke(g, '#152433', 1, 0, '#152433', '#1b3538')
  }
}
