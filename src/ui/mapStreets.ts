// Road geometry for the HUD, dashboard and city atlas. Every physical street
// in this city is at road level; the overhead spans are scenery, not routes.
import { roads, type Road } from '../../shared/roads'

type StreetGroup = { halfWidth: number; primary: boolean; path: Path2D }
function groupStreets(network: readonly Road[]) {
  const byWidth = new Map<number, Path2D>()
  for (const [i, road] of network.entries()) {
    const key = i === 0 ? -road.halfWidth : road.halfWidth
    let path = byWidth.get(key)
    if (!path) byWidth.set(key, (path = new Path2D()))
    const [first] = road.samples
    path.moveTo(first.x, first.z) // Never join the end of one street to the next.
    for (let i = 1; i < road.samples.length; i++) path.lineTo(road.samples[i].x, road.samples[i].z)
    if (road.loop) path.closePath()
  }
  return Array.from(byWidth, ([key, path]) => ({ halfWidth: Math.abs(key), primary: key < 0, path }))
}
let streets: StreetGroup[] | undefined
function stroke(g: CanvasRenderingContext2D, ink: string, factor: number, extra = 0, ringInk = ink) {
  for (const { halfWidth, primary, path } of (streets ??= groupStreets(roads))) {
    g.strokeStyle = primary ? ringInk : ink
    g.lineWidth = halfWidth * factor + extra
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
    stroke(g, '#7c8897', 1.38, 0, '#a1a8b6')
    stroke(g, '#384456', 1.07, 0, '#445063')
  } else {
    stroke(g, '#415770', 1.46)
    stroke(g, '#152433', 1)
  }
}
