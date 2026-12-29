import { RoadProjection } from './roadProjection'
import { cityLinkPlan, cityLinkStart, roadRole } from './cityLinks'
import { lumenNodes, lumenRoads } from './lumen'
import { districtFor } from './territories'
import { forestHeight, northNodes, northRoads } from './north'

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const mod = (x: number, l: number) => ((x % l) + l) % l
export const angle = (a: number) => mod(a + Math.PI, Math.PI * 2) - Math.PI
export interface Pose {
  x: number
  z: number
  yaw: number
}
export const offset = (p: Pose, right = 0, forward = 0): Pose => ({
  x: p.x + right * Math.cos(p.yaw) + forward * Math.sin(p.yaw),
  z: p.z - right * Math.sin(p.yaw) + forward * Math.cos(p.yaw),
  yaw: p.yaw,
})
export const distance = (a: Pose, b: Pose) => Math.hypot(a.x - b.x, a.z - b.z)
const rise = (v: number) => {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}
export const ground = (x: number, z: number) => {
  const city =
    Math.sin(x * 0.016) * 1.5 +
    Math.sin(z * 0.012) * 1.9 +
    9 * clamp((x - 415) / 170) ** 2 +
    17 * clamp((x - 590) / 190) ** 1.4 +
    7 * clamp((z - 365) / 130) ** 1.25
  // A terraced climb north of the old ridge, a flat runway and a quay.
  // Ease out the old height field only outside the original streets.
  const rim =
    rise((z - 625) / 685) * (51 + 11 * Math.sin(x * 0.007 + z * 0.004)) * (1 - rise((x - 670) / 490))
  const apron = rise((x - 835) / 530)
  const quay = rise((-x - 705) / 292)
  const foundry = rise((-z - 582) / 489)
  const h = mix(mix(mix(city + rim, 1.65, quay), 3.4, foundry), 24.8, apron)
  return z <= 1255 ? h : forestHeight(x, z, h)
}
// Small real offsets also used by asphalt meshes and road paint at junctions.
export const roadLayer = (ri: number) => (ri >= northRoadStart ? 20 + ri - northRoadStart : ri) * 0.0025
export const surface = (x: number, z: number) =>
  ground(x, z) + 0.009 * Math.sin(z * 1.7 + x) * Math.sin(x * 0.15) + 0.006 * Math.cos(z * 0.5 + x * 0.8)
type XY = [number, number]
const points: XY[] = [
  [0, 0],
  [0, 130],
  [16, 235],
  [80, 310],
  [200, 340],
  [320, 335],
  [415, 275],
  [495, 272],
  [570, 205],
  [567, 90],
  [515, 0],
  [488, -94],
  [520, -190],
  [465, -270],
  [338, -276],
  [245, -245],
  [180, -258],
  [95, -300],
  [5, -255],
  [-12, -158],
  [0, -85],
]
export const width = 10.5
const cubic = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
export class Road {
  samples: (Pose & { s: number })[] = []
  length = 0
  knots: number[] = []
  private readonly projection: RoadProjection
  private segments: Uint32Array
  private readonly turns: Float64Array
  constructor(
    ctrl: XY[],
    public loop = true,
    resolution = 48,
    public halfWidth = width,
    public speedLimit = 60,
  ) {
    const n = ctrl.length,
      get = (i: number) => ctrl[loop ? mod(i, n) : clamp(i, 0, n - 1)]
    const add = (x: number, z: number) => {
      const last = this.samples.at(-1)
      if (last) {
        this.length += Math.hypot(x - last.x, z - last.z)
        last.yaw = Math.atan2(x - last.x, z - last.z)
      }
      this.samples.push({ x, z, yaw: last?.yaw ?? 0, s: this.length })
    }
    const count = loop ? n : n - 1
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)]
      for (let j = 0; j < resolution; j++) {
        const at = (k: number) => cubic(a[k], b[k], c[k], d[k], j / resolution)
        add(at(0), at(1))
        if (!j) this.knots.push(this.length)
      }
    }
    add(...get(count))
    this.projection = new RoadProjection(this.samples)
    // Each cell gives a lower bound into the original curve. Keep the
    // original segment and interpolation even across very short spans.
    this.segments = this.indexSegments()
    this.turns = new Float64Array(this.samples.length - 1)
    for (let i = 0; i < this.turns.length; i++)
      this.turns[i] = angle(this.samples[i + 1].yaw - this.samples[i].yaw)
  }
  // A fork uses the main route's progress scale, not its physical length.
  remapProgress(length: number, progress: (s: number) => number) {
    for (const p of this.samples) p.s = progress(p.s)
    this.length = length
    this.segments = this.indexSegments()
  }
  private indexSegments() {
    const segments = new Uint32Array(Math.floor(this.length / 4) + 1)
    for (let k = 0, i = 0; k < segments.length; k++) {
      while (i + 2 < this.samples.length && this.samples[i + 1].s <= k * 4) i++
      segments[k] = i
    }
    return segments
  }
  private segment(s: number) {
    let i = this.segments[Math.floor(s / 4)] ?? 0
    while (i + 2 < this.samples.length && this.samples[i + 1].s <= s) i++
    return i
  }
  heading(s: number) {
    s = this.loop ? mod(s, this.length) : clamp(s, 0, this.length)
    const i = this.segment(s), a = this.samples[i]
    return a.yaw + this.turns[i] * ((s - a.s) / (this.samples[i + 1].s - a.s))
  }
  at(s: number, lane = 0): Pose {
    s = this.loop ? mod(s, this.length) : clamp(s, 0, this.length)
    const i = this.segment(s)
    const a = this.samples[i],
      b = this.samples[i + 1],
      t = (s - a.s) / (b.s - a.s)
    const x = mix(a.x, b.x, t), z = mix(a.z, b.z, t), yaw = a.yaw + this.turns[i] * t
    return lane === 0 ? { x, z, yaw } : { x: x + lane * Math.cos(yaw), z: z - lane * Math.sin(yaw), yaw }
  }
  nearest(p: Pose) {
    const { s, d } = this.projection.project(p.x, p.z)
    const q = this.at(s)
    return { s, d, lane: (p.x - q.x) * Math.cos(q.yaw) - (p.z - q.z) * Math.sin(q.yaw) }
  }
}
export const ring = new Road(points)
const established = [
  ring,
  new Road(
    [
      [0, 130],
      [145, 130],
      [290, 74],
      [410, 52],
      [515, 0],
    ],
    false,
  ),
  new Road(
    [
      [200, 340],
      [200, 240],
      [237, 98],
      [298, -68],
      [245, -245],
    ],
    false,
  ),
  // Outer roads follow three different landscapes and rejoin the circuit.
  new Road(
    [
      [320, 335],
      [349, 432],
      [460, 514],
      [583, 497],
      [698, 411],
      [728, 334],
      [669, 269],
      [653, 203],
      [777, 151],
      [787, 53],
      [690, 44],
      [567, 90],
    ],
    false,
    36,
    11.6,
    90,
  ),
  new Road(
    [
      [465, -270],
      [488, -401],
      [389, -492],
      [255, -500],
      [86, -493],
      [-48, -411],
      [5, -255],
    ],
    false,
    36,
    12.2,
    110,
  ),
  new Road(
    [
      [-12, -158],
      [-113, -164],
      [-186, -89],
      [-195, 23],
      [-157, 171],
      [-86, 246],
      [16, 235],
    ],
    false,
    36,
    7.4,
    50,
  ),
  new Road(
    [
      [-186, -89],
      [-115, -65],
      [-46, -79],
      [0, -85],
    ],
    false,
    32,
    6.9,
    40,
  ),
  new Road(
    [
      [583, 497],
      [534, 435],
      [487, 362],
      [495, 272],
    ],
    false,
    32,
    7.6,
    60,
  ),
  new Road(
    [
      [255, -500],
      [227, -432],
      [238, -347],
      [245, -245],
    ],
    false,
    32,
    8.8,
    70,
  ),
  new Road(
    [
      [0, -85],
      [102, -108],
      [210, -85],
      [298, -68],
    ],
    false,
    36,
    7.1,
    50,
  ),
  // Western waterfront, an old market cross street, the freight bypass
  // and the north end of the Meridian. Keep old indices stable for saves.
  new Road(
    [
      [-186, -89],
      [-305, -119],
      [-458, -118],
      [-556, -25],
      [-557, 145],
      [-507, 290],
      [-400, 350],
      [-325, 463],
      [-237, 564],
      [-93, 607],
      [55, 592],
      [208, 563],
      [349, 432],
    ],
    false,
    36,
    10.4,
    80,
  ),
  new Road(
    [
      [-157, 171],
      [-245, 210],
      [-355, 195],
      [-433, 218],
      [-507, 290],
    ],
    false,
    32,
    8.1,
    50,
  ),
  new Road(
    [
      [-48, -411],
      [-164, -451],
      [-291, -456],
      [-410, -401],
      [-468, -271],
      [-458, -118],
    ],
    false,
    36,
    11.1,
    90,
  ),
  new Road(
    [
      [200, 340],
      [171, 411],
      [91, 475],
      [55, 592],
    ],
    false,
    36,
    9.8,
    70,
  ),
  // 14. Бульвар Мираж
  new Road(
    [
      [-410, -401],
      [-514, -479],
      [-655, -502],
      [-789, -558],
      [-956, -551],
      [-1072, -479],
      [-1126, -362],
      [-1126, -216],
      [-1126, 0],
      [-1126, 244],
      [-1126, 468],
      [-1126, 590],
      [-1060, 699],
      [-934, 733],
      [-808, 672],
      [-670, 693],
      [-562, 648],
      [-495, 545],
      [-414, 526],
      [-325, 463],
    ],
    false,
    40,
    10.8,
    70,
  ),
  // 15. Радиогорный перевал
  new Road(
    [
      [-93, 607],
      [-108, 757],
      [-239, 841],
      [-371, 897],
      [-405, 1008],
      [-351, 1110],
      [-218, 1133],
      [-84, 1024],
      [33, 1014],
      [95, 1105],
      [14, 1204],
      [-102, 1262],
      [-104, 1385],
      [36, 1468],
      [210, 1437],
      [326, 1347],
      [432, 1353],
      [563, 1436],
      [678, 1410],
      [775, 1275],
      [731, 1153],
      [593, 1100],
      [443, 1169],
      [307, 1157],
      [270, 1030],
      [373, 931],
      [504, 910],
      [615, 828],
      [601, 714],
      [496, 635],
      [460, 514],
    ],
    false,
    40,
    9.4,
    80,
  ),
  // 16. Аэродром Вектор
  new Road(
    [
      [728, 334],
      [860, 351],
      [977, 464],
      [1011, 658],
      [972, 827],
      [1006, 1005],
      [1142, 1103],
      [1328, 1116],
      [1483, 1025],
      [1550, 847],
      [1550, 646],
      [1550, 390],
      [1550, 120],
      [1550, -160],
      [1550, -441],
      [1550, -689],
      [1550, -868],
      [1478, -993],
      [1311, -1015],
      [1173, -917],
      [1160, -739],
      [1215, -583],
      [1174, -404],
      [1065, -270],
      [996, -113],
      [896, -35],
      [787, 53],
    ],
    false,
    40,
    12.6,
    130,
  ),
  // 17. Коксохим
  new Road(
    [
      [488, -401],
      [636, -484],
      [754, -625],
      [777, -769],
      [693, -922],
      [739, -1087],
      [670, -1240],
      [522, -1282],
      [450, -1282],
      [332, -1282],
      [107, -1282],
      [-114, -1282],
      [-336, -1282],
      [-437, -1282],
      [-524, -1282],
      [-661, -1197],
      [-681, -1043],
      [-545, -921],
      [-411, -891],
      [-282, -825],
      [-242, -677],
      [-165, -571],
      [-164, -451],
    ],
    false,
    40,
    11.6,
    100,
  ),
  // 18. Мыс Семи Ветров
  new Road(
    [
      [-934, 733],
      [-903, 901],
      [-974, 1030],
      [-915, 1174],
      [-758, 1229],
      [-656, 1164],
      [-580, 1044],
      [-405, 1008],
    ],
    false,
    40,
    8.7,
    70,
  ),
  // 19. Высотное шоссе
  new Road(
    [
      [775, 1275],
      [920, 1344],
      [1113, 1347],
      [1206, 1257],
      [1142, 1103],
    ],
    false,
    40,
    10.4,
    110,
  ),
  // 20. Литейный тракт
  new Road(
    [
      [1311, -1015],
      [1282, -1172],
      [1189, -1312],
      [1025, -1314],
      [918, -1206],
      [739, -1087],
    ],
    false,
    40,
    10.8,
    100,
  ),
  // 21. Старый карьер
  new Road(
    [
      [-681, -1043],
      [-822, -1048],
      [-967, -1096],
      [-1114, -1043],
      [-1132, -901],
      [-1017, -814],
      [-866, -765],
      [-789, -558],
    ],
    false,
    40,
    9,
    70,
  ),
  ...lumenRoads.map(({ points, width, speed }) => new Road(points, false, 14, width, speed)),
]
const { links: cityLinks, nodes: cityLinkNodes } = cityLinkPlan(established)
export const northRoadStart = established.length + cityLinks.length
export const roads = [
  ...established,
  ...cityLinks.map(r => new Road(r.points, false, 20, r.width, r.speed)),
  ...northRoads.map(r => new Road(r.points, false, 32, r.width, r.speed)),
]
export const cityLink = (ri: number) => cityLinks[ri - cityLinkStart]
export const roadRoles = roads.map((_, ri) => ri >= northRoadStart ? 'country' : roadRole(ri, cityLinks))
export const roadNames = [
  'Кольцо Лиоры',
  'Северный проспект',
  'Меридиан',
  'Серпантин маяков',
  'Обходной порт',
  'Старый сад',
  'Рыночная',
  'Звёздный спуск',
  'Таможенная',
  'Курьерская',
  'Набережная Ауры',
  'Медный ряд',
  'Грузовая дуга',
  'Аллея ботаников',
  'Бульвар Мираж',
  'Радиогорный перевал',
  'Аэродром Вектор',
  'Коксохим',
  'Мыс Семи Ветров',
  'Высотное шоссе',
  'Литейный тракт',
  'Старый карьер',
  ...lumenRoads.map(r => r.name),
  ...cityLinks.map(r => r.name),
  ...northRoads.map(r => r.name),
]
export function areaOf(road: number, s: number) {
  return districtFor(roads[road].at(s))
}
/** Return a free drive recovery pose on the closest road in the driver's direction. */
export function locate(p: Pose): Pose {
  const options = roads.map((road) => ({ road, ...road.nearest(p) })).sort((a, b) => a.d - b.d)
  const q = options[0].road.at(options[0].s)
  if (Math.cos(q.yaw - p.yaw) < 0) q.yaw = angle(q.yaw + Math.PI)
  return q
}
// [road owning the node, knot index, crossing street, ...additional streets].
export const junctionDefs = [
  [0, 1, 1],
  [0, 4, 2, 13],
  [0, 10, 1],
  [0, 15, 2, 8],
  [2, 2, 1],
  [0, 5, 3],
  [0, 9, 3],
  [0, 13, 4],
  [0, 18, 4],
  [0, 19, 5],
  [0, 2, 5],
  [5, 2, 6, 10],
  [0, 20, 6, 9],
  [3, 3, 7],
  [0, 7, 7],
  [4, 3, 8],
  [2, 3, 9],
  [3, 1, 10],
  [5, 4, 11],
  [10, 5, 11],
  [4, 5, 12],
  [10, 2, 12],
  [10, 10, 13],
  [12, 3, 14],
  [10, 7, 14],
  [10, 9, 15],
  [3, 2, 15],
  [3, 5, 16],
  [3, 9, 16],
  [4, 1, 17],
  [12, 1, 17],
  [14, 13, 18],
  [15, 4, 18],
  [15, 19, 19],
  [16, 6, 19],
  [16, 18, 20],
  [17, 5, 20],
  [17, 16, 21],
  [14, 3, 21],
  ...lumenNodes,
  ...cityLinkNodes,
  ...northNodes(northRoadStart),
]
export const junctions = junctionDefs.map(([r, k, second]) => {
  const road = roads[r]
  const station = k === road.knots.length && !road.loop ? road.length : road.knots[k]
  let p = road.at(station)
  if (r === 2 && second === 1) {
    // Find the shared centre of the two interior boulevards.
    for (let j = 0; j < 9; j++) for (const road of [roads[second], roads[r]]) p = road.at(road.nearest(p).s)
  }
  return p
})
export const connections = junctionDefs.map(([main, , ...others], node) =>
  [main, ...others].map((ri, i) => {
    const road = roads[ri],
      s = road.nearest(junctions[node]).s
    return { node, ri, road, s, primary: i === 0 }
  }),
)
export const crossing = (p: Pose, pad = 0) => junctions.some((j) => distance(p, j) < 17 + pad)
export { random } from './random'
