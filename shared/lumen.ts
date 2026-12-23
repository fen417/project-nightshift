// Planning datum for the Lumen quarter, SW of Liora. X east / Z north, metres.
// Pure data shared by physics, traffic, the atlas, building shells and retail.
// The physical construction matches the flat, dry plateau; no legacy road,
// career territory, race key or save index is renumbered.
export const lumenFirstRoad = 22
export const lumenX = [-1436, -1306, -1160, -998, -844] as const
export const lumenZ = [-1460, -1372, -1278, -1184] as const
export const lumenHalfX = [7.5, 8.5, 10.6, 7.8, 8.4] as const
export const lumenHalfZ = [8.2, 8.0, 10.4, 8.8] as const
export const lumenWalk = 6
export const lumenWalkY = 0.2
export const lumenBlocks = lumenZ.slice(0, -1).flatMap((z, row) =>
  lumenX.slice(0, -1).map((x, col) => ({
    id: 'lumen-r' + row + 'c' + col,
    row,
    col,
    x0: x + lumenHalfX[col] + lumenWalk,
    x1: lumenX[col + 1] - lumenHalfX[col + 1] - lumenWalk,
    z0: z + lumenHalfZ[row] + lumenWalk,
    z1: lumenZ[row + 1] - lumenHalfZ[row + 1] - lumenWalk,
  })),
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
  ...lumenZ.map((z, row) => ({
    name: ['Линия Фонарей', 'Улица Латунных Мастерских', 'Биржевой бульвар', 'Пассаж Люмен'][row],
    points: lumenX.map((x): XY => [x, z]),
    width: lumenHalfZ[row],
    speed: [50, 40, 60, 40][row],
    finish: [0x86848a, 0x927e73, 0x8e9297, 0x95847f][row],
    wear: [83, 142, 48, 72][row],
  })),
  ...lumenX.map((x, col) => ({
    name: ['Западная Аркада', 'Шёлковая улица', 'Проспект Маяка', 'Улица Витражей', 'Медный проспект'][col],
    points: lumenZ.map((z): XY => [x, z]),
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
]
export const isLumenRoad = (ri: number) => ri >= lumenFirstRoad && ri < lumenFirstRoad + lumenRoads.length
// A nonloop Road deliberately does not store a knot for its very last point.
// The road graph resolves its terminal control point to road.length.
export const lumenNodes = lumenZ
  .flatMap((_, row) =>
    lumenX.map((_, col) => {
      const h = lumenFirstRoad + row,
        v = lumenFirstRoad + lumenZ.length + col
      const arms = [h, col, v]
      if (row === 3 && col === 2) arms.push(31)
      if (row === 2 && col === 4) arms.push(32)
      return arms
    }),
  )
  .concat([
    [21, 3, 31],
    [17, 15, 32],
  ])
export const lumenBends = [
  [0, 0],
  [0, 4],
  [3, 0],
  [3, 4],
].map(([r, c]) => ({
  row: r,
  col: c,
  x: lumenX[c],
  z: lumenZ[r],
  dx: (c === 0 ? -1 : 1) * lumenHalfX[c],
  dz: (r === 0 ? -1 : 1) * lumenHalfZ[r],
  road: lumenFirstRoad + r,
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
  if (x < -1446 || x > -835 || z < -1470 || z > -1174) return -1
  for (const b of lumenBends) {
    const u = (x - b.x) / b.dx,
      v = (z - b.z) / b.dz
    if (u >= 0 && v >= 0 && u * u + v * v <= 1) return b.road
  }
  return -1
}
