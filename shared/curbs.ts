import { clamp, crossing, offset, roads, type Pose } from './roads'
import { openEdge } from './roadGraph'

export const facilities = [
  { ri: 0, s: 72, side: -1, name: 'Неон', shop: false },
  { ri: 0, s: 384, side: 1, name: 'Мастерская 07', shop: true },
  { ri: 0, s: 1200, side: 1, name: 'Пит-лейн', shop: true },
  { ri: 0, s: 1848, side: -1, name: 'Гавань', shop: false },
  { ri: 1, s: 72, side: 1, name: 'Депо 14', shop: true },
  { ri: 2, s: 144, side: -1, name: 'Каскад', shop: false },
  { ri: 3, s: 480, side: -1, name: 'Метеор', shop: false },
  { ri: 4, s: 576, side: 1, name: 'Судоверфь', shop: true },
  { ri: 5, s: 384, side: -1, name: 'Вишнёвый сад', shop: true },
  { ri: 7, s: 120, side: -1, name: 'Альтиметр', shop: false },
  { ri: 10, s: 456, side: 1, name: 'Марина', shop: true },
  { ri: 10, s: 1080, side: -1, name: 'Лотос', shop: false },
  { ri: 12, s: 336, side: -1, name: 'Медеплавильная', shop: true },
  { ri: 14, s: 240, side: 1, name: 'Мираж', shop: false },
  { ri: 15, s: 3600, side: 1, name: 'Радиомачта', shop: true },
  { ri: 16, s: 240, side: -1, name: 'Вектор', shop: true },
  { ri: 17, s: 2880, side: 1, name: 'Коксохим', shop: false },
]
export function facilityAt(ri: number, s: number, side: number, len = 24) {
  return facilities.find((f) => f.ri === ri && f.side === side && Math.abs(f.s - s) < len)
}
// Recessed service yards are part of the road mesh and of the same collision
// boundary as the rest of the street. They do not change saved depot IDs.
export const hideouts = [
  { ri: 5, s: 288, side: 1, name: 'Арка садовника' },
  { ri: 1, s: 384, side: -1, name: 'Двор типографии' },
  { ri: 3, s: 696, side: 1, name: 'Лесопилка' },
  { ri: 12, s: 480, side: -1, name: 'Сухой док' },
  { ri: 14, s: 2328, side: -1, name: 'Двор мотеля' },
  { ri: 15, s: 1872, side: -1, name: 'Измерительный пост' },
  { ri: 16, s: 4200, side: 1, name: 'Ангар 9' },
  { ri: 17, s: 1056, side: -1, name: 'Шлаковый тупик' },
].map((f) => ({ ...f, point: roads[f.ri].at(f.s, f.side * (roads[f.ri].halfWidth + 4.2)) }))
export function yardAt(ri: number, s: number, side: number, len = 30) {
  return hideouts.find((y) => y.ri === ri && y.side === side && Math.abs(s - y.s) < len)
}
export function edge(ri: number, s: number, side: number) {
  const road = roads[ri],
    stop = facilityAt(ri, s, side, 26)
  const yard = yardAt(ri, s, side)
  if (yard) {
    const u = clamp((30 - Math.abs(s - yard.s)) / 19)
    return side * (road.halfWidth + 8.5 * u * u * (3 - 2 * u))
  }
  const t = stop ? clamp((26 - Math.abs(s - stop.s)) / 15) : 0
  return side * (road.halfWidth + 5 * t * t * (3 - 2 * t))
}
export function entrance(ri: number, s: number, side: number) {
  const r = roads[ri]
  return r.at(s, side * (r.halfWidth - 1.8))
}
interface Curb {
  a: Pose
  b: Pose
  side: number
  start: number
  end: number
}
function makeCurbs(ri: number) {
  const road = roads[ri]
  const out: Curb[] = []
  const add = (s: number, t: number, side: number) => {
    const mid = (s + t) / 2
    const q = road.at(mid, edge(ri, mid, side))
    if (crossing(q, 23)) {
      if (t - s > 1) {
        add(s, mid, side)
        add(mid, t, side)
        return
      }
      if (openEdge(q, road)) return
    }
    const a = road.at(s, edge(ri, s, side)),
      b = road.at(t, edge(ri, t, side))
    // Skip singular triangles on the inside of very tight bends.
    if (Math.hypot(a.x - b.x, a.z - b.z) < 0.03) return
    out.push({ a, b, side, start: s, end: t })
  }
  for (const side of [-1, 1])
    for (let s = 0; s < road.length; s += 4) add(s, Math.min(road.length, s + 4), side)
  return out
}
export const curbs = roads.map((_, i) => makeCurbs(i))
export const facilityModel = (ri: number, s: number, side: number) => {
  const p = offset(roads[ri].at(s), side * (roads[ri].halfWidth + 20))
  p.yaw += (side * Math.PI) / 2
  return p
}
