// Planning datum for the Lumen quarter, SW of Liora. X east / Z north, metres.
// Pure data shared by physics, traffic, the atlas, building shells and retail.
// The physical construction matches the flat, dry plateau; no legacy road,
// career territory, race key or save index is renumbered.
export const lumenFirstRoad = 22
export const lumenX = [-1436, -1306, -1160, -998, -844, -690, -540] as const
export const lumenZ = [-1460, -1372, -1278, -1184, -1558, -1668, -1776] as const
export const lumenHalfX = [7.5, 8.5, 10.6, 7.8, 8.4, 9, 8.1] as const
export const lumenHalfZ = [8.2, 8.0, 10.4, 8.8, 10.2, 8.8, 7.6] as const
export const lumenWalk = 6
export const lumenWalkY = 0.2
// Keep the original addresses (row 0–2, col 0–3). The expansion steps down
// twice at the foundry edge, rather than extending a rectangle across its access.
const bands = [
  [0, 1, 6],
  [1, 2, 4],
  [2, 3, 4],
  [4, 0, 6],
  [5, 4, 6],
  [6, 5, 5],
]
const crossId = [22, 23, 24, 25, 33, 34, 35]
const meridian = (row: number, col: number) => (col > 4 ? 36 + col : (row >= 4 ? 36 : 26) + col)
export const lumenBlocks = bands.flatMap(([row, next, count]) =>
  Array.from({ length: count }, (_, col) => ({
    id: 'lumen-r' + row + 'c' + col,
    row,
    col,
    x0: lumenX[col] + lumenHalfX[col] + lumenWalk,
    x1: lumenX[col + 1] - lumenHalfX[col + 1] - lumenWalk,
    z0: lumenZ[row] + lumenHalfZ[row] + lumenWalk,
    z1: lumenZ[next] - lumenHalfZ[next] - lumenWalk,
    // IDs for the S,N,W,E boundaries. A district block need not have a
    // street on the same datum beyond the next intersection.
    edges: [crossId[row], crossId[next], meridian(row, col), meridian(row, col + 1)],
  })),
)
export const inLumen = (x: number, z: number, pad = 0) =>
  bands.some(
    ([row, next, n]) =>
      x >= lumenX[0] - pad && x <= lumenX[n] + pad && z >= lumenZ[row] - pad && z <= lumenZ[next] + pad,
  )
type XY = [number, number]
interface Avenue {
  name: string
  points: XY[]
  width: number
  speed: number
  finish: number
  wear: number
}
export const lumenRoads: Avenue[] = [
  ...lumenZ.slice(0, 4).map((z, row) => ({
    name: ['Линия Фонарей', 'Улица Латунных Мастерских', 'Биржевой бульвар', 'Пассаж Люмен'][row],
    points: lumenX.slice(0, row < 2 ? 7 : 5).map((x): XY => [x, z]),
    width: lumenHalfZ[row],
    speed: [50, 40, 60, 40][row],
    finish: [0x86848a, 0x927e73, 0x8e9297, 0x95847f][row],
    wear: [83, 142, 48, 72][row],
  })),
  ...lumenX.slice(0, 5).map((x, col) => ({
    name: ['Западная Аркада', 'Шёлковая улица', 'Проспект Маяка', 'Улица Витражей', 'Медный проспект'][col],
    points: lumenZ.slice(0, 4).map((z): XY => [x, z]),
    width: lumenHalfX[col],
    speed: [40, 50, 60, 40, 50][col],
    finish: [0x967d72, 0x87818a, 0x9a9690, 0x8d867e, 0x848189][col],
    wear: [152, 95, 53, 82, 103][col],
  })),
  {
    name: 'Карьерный подъезд',
    points: [
      [-1160, -1184],
      [-1160, -1139],
      [-1151, -1093],
      [-1114, -1043],
    ],
    width: 9.4,
    speed: 50,
    finish: 0x837e79,
    wear: 138,
  },
  {
    name: 'Проезд Литейщиков',
    points: [
      [-844, -1278],
      [-815, -1278],
      [-793, -1278],
      [-736, -1250],
      [-661, -1197],
    ],
    width: 9.0,
    speed: 60,
    finish: 0x8d8279,
    wear: 122,
  },
  ...lumenZ.slice(4).map((z, i) => ({
    name: ['Проспект Террас', 'Театральная линия', 'Сады Южной дуги'][i],
    points: lumenX.slice(0, i === 2 ? 6 : 7).map((x): XY => [x, z]),
    width: lumenHalfZ[4 + i],
    speed: [70, 50, 40][i],
    finish: [0x989792, 0x86776c, 0x81857a][i],
    wear: [54, 84, 102][i],
  })),
  ...lumenX.slice(0, 5).map((x, i) => ({
    name: ['Садовый ряд', 'Аллея Секвой', 'Коронный проспект', 'Площадь Сцены', 'Южный Меридиан'][i],
    points: [0, 4, 5, 6].map((j): XY => [x, lumenZ[j]]),
    width: lumenHalfX[i],
    speed: [40, 40, 60, 50, 60][i],
    finish: [0x898578, 0x81847a, 0x989590, 0x937b71, 0x827e77][i],
    wear: [112, 99, 50, 91, 89][i],
  })),
  ...[5, 6].map((col, i) => ({
    name: ['Проспект Портика', 'Стекольная улица'][i],
    points: (i ? [5, 4, 0, 1] : [6, 5, 4, 0, 1]).map((j): XY => [lumenX[col], lumenZ[j]]),
    width: lumenHalfX[col],
    speed: i ? 40 : 60,
    finish: i ? 0x83796c : 0x909695,
    wear: i ? 115 : 63,
  })),
  {
    name: 'Бульвар Каменотёсов',
    points: [
      [-1436, -1184],
      [-1436, -1118],
      [-1402, -1024],
      [-1336, -944],
      [-1233, -907],
      [-1132, -901],
    ],
    width: 8.2,
    speed: 60,
    finish: 0x928775,
    wear: 92,
  },
  {
    name: 'Ворота Чугунного ряда',
    points: [
      [-540, -1372],
      [-491, -1371],
      [-453, -1353],
      [-438, -1317],
      [-437, -1282],
    ],
    width: 8.1,
    speed: 50,
    finish: 0x82776d,
    wear: 121,
  },
]
export const isLumenRoad = (ri: number) => ri >= lumenFirstRoad && ri < lumenFirstRoad + lumenRoads.length
// A nonloop Road deliberately does not store a knot for its very last point.
// The road graph resolves its terminal control point to road.length.
// Declare a single junction for each shared knot, including the continuation of
// a saved road with a new ID. Keep the pre-existing node order for legacy routes.
const hits = new Map<string, { ri: number; k: number }[]>()
for (const [i, road] of lumenRoads.entries())
  for (const [k, p] of road.points.entries()) {
    const key = p.join(','),
      list = hits.get(key) ?? []
    list.push({ ri: lumenFirstRoad + i, k })
    hits.set(key, list)
  }
function take(x: number, z: number) {
  const key = x + ',' + z,
    list = hits.get(key)!
  hits.delete(key)
  return [list[0].ri, list[0].k, ...list.slice(1).map((a) => a.ri)]
}
export const lumenNodes = lumenZ.slice(0, 4).flatMap((z) => lumenX.slice(0, 5).map((x) => take(x, z)))
lumenNodes.push([21, 3, 31], [17, 15, 32])
for (const [key, list] of hits)
  if (list.length > 1) {
    const [x, z] = key.split(',').map(Number)
    lumenNodes.push(take(x, z))
  }
lumenNodes.push([21, 4, 43], [17, 13, 44])
// Only terminal two-arm corners need a round kerb fan; T and X junctions
// already have a complete asphalt ribbon and a physical curb on each side.
export const lumenBends = [
  [3, 4, 1, 1],
  [6, 0, -1, -1],
  [6, 5, 1, -1],
  [5, 6, 1, -1],
].map(([r, c, signX, signZ]) => ({
  row: r,
  col: c,
  x: lumenX[c],
  z: lumenZ[r],
  dx: signX * lumenHalfX[c],
  dz: signZ * lumenHalfZ[r],
  road: crossId[r],
}))
// Complement the two open ribbon ends at an L-bend with the missing outside
// quadrant. The same eight segments construct the visible kerb and Rapier wall.
export const lumenBendArcs = lumenBends.flatMap((bend) =>
  Array.from({ length: 8 }, (_, i) => {
    const p = (step: number, pad = 0) => {
      const t = (step * Math.PI) / 16
      return {
        x: bend.x + (bend.dx + Math.sign(bend.dx) * pad) * Math.cos(t),
        z: bend.z + (bend.dz + Math.sign(bend.dz) * pad) * Math.sin(t),
        yaw: 0,
      }
    }
    return { bend, a: p(i), b: p(i + 1), outerA: p(i, lumenWalk), outerB: p(i + 1, lumenWalk) }
  }),
)
export function lumenCornerRoad(x: number, z: number) {
  if (x < -1446 || x > -529 || z < -1787 || z > -1174) return -1
  for (const b of lumenBends) {
    const u = (x - b.x) / b.dx,
      v = (z - b.z) / b.dz
    if (u >= 0 && v >= 0 && u * u + v * v <= 1) return b.road
  }
  return -1
}
