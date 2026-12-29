// Northern forest. A knot shared by two roads is always a junction.
// Leave the endpoints on the original splines so saved stations never move.
type XY = [number, number]
interface ForestRoad {
  name: string
  width: number
  speed: number
  wear: number
  points: XY[]
}

const cape: XY = [-758, 1229],
  pass: XY = [563, 1436]
const west: XY = [-870, 1690],
  saddle: XY = [-1040, 2280],
  bluff: XY = [-790, 2750]
const pines: XY = [-280, 3070],
  summit: XY = [420, 3100],
  crag: XY = [966, 2900]
const east: XY = [1190, 2470],
  fork: XY = [1020, 1980],
  descent: XY = [705, 1740]
const mill: XY = [-350, 1810],
  ford: XY = [180, 1730]
const slope: XY = [-540, 2280],
  clearing: XY = [60, 2210],
  hollow: XY = [690, 2350]
const rocks: XY = [-275, 2640],
  ridge: XY = [330, 2670]

// The three perimeter roads meet end to end at pines and east. Keep two
// control points on each side collinear so the asphalt and wall caps align.
export const northRoads: ForestRoad[] = [
  {
    name: 'Тракт Семи Ветров',
    width: 8,
    speed: 80,
    wear: 94,
    points: [
      cape,
      [-715, 1350],
      [-758, 1510],
      west,
      [-910, 1860],
      [-1027, 2000],
      [-1065, 2135],
      saddle,
      [-994, 2430],
      [-938, 2610],
      bluff,
      [-640, 2900],
      [-524, 3070],
      [-410, 3070],
      pines,
    ],
  },
  {
    name: 'Северный гребень',
    width: 8,
    speed: 90,
    wear: 103,
    points: [
      pines,
      [-150, 3070],
      [15, 3070],
      [175, 3060],
      summit,
      [650, 3130],
      [835, 3058],
      crag,
      [1104, 2820],
      [1190, 2720],
      [1190, 2600],
      east,
    ],
  },
  {
    name: 'Кедровый спуск',
    width: 8,
    speed: 80,
    wear: 82,
    points: [
      east,
      [1190, 2340],
      [1190, 2210],
      [1110, 2095],
      fork,
      [906, 1810],
      descent,
      [593, 1670],
      [550, 1570],
      pass,
    ],
  },
  {
    name: 'Лесопильная дорога',
    width: 6.1,
    speed: 60,
    wear: 182,
    points: [
      west,
      [-715, 1735],
      [-570, 1817],
      mill,
      [-190, 1770],
      [10, 1670],
      ford,
      [350, 1815],
      [519, 1810],
      descent,
    ],
  },
  {
    name: 'Долгая просека',
    width: 7.2,
    speed: 90,
    wear: 144,
    points: [
      saddle,
      [-883, 2255],
      [-740, 2300],
      slope,
      [-340, 2250],
      [-145, 2245],
      clearing,
      [266, 2205],
      [473, 2270],
      hollow,
      [840, 2440],
      [1010, 2480],
      east,
    ],
  },
  {
    name: 'Тропа каменных сосен',
    width: 5.8,
    speed: 60,
    wear: 209,
    points: [
      bluff,
      [-660, 2690],
      [-530, 2580],
      [-418, 2570],
      rocks,
      [-165, 2715],
      [-52, 2740],
      [167, 2700],
      ridge,
      [520, 2670],
      [678, 2780],
      [818, 2810],
      crag,
    ],
  },
  {
    name: 'Петли лесника',
    width: 5.9,
    speed: 50,
    wear: 179,
    points: [
      mill,
      [-370, 1910],
      [-480, 1960],
      [-665, 1935],
      [-755, 1960],
      [-790, 2015],
      [-755, 2075],
      [-642, 2095],
      [-562, 2160],
      slope,
    ],
  },
  {
    name: 'Перевал Трёх Шпилек',
    width: 6.4,
    speed: 50,
    wear: 158,
    points: [
      slope,
      [-515, 2380],
      [-390, 2430],
      [-180, 2410],
      [-89, 2440],
      [-65, 2495],
      [-96, 2543],
      [-215, 2565],
      rocks,
      [-316, 2720],
      [-418, 2760],
      [-458, 2816],
      [-419, 2865],
      [-284, 2878],
      [-145, 2850],
      [-82, 2872],
      [-65, 2920],
      [-104, 2965],
      [-224, 2990],
      pines,
    ],
  },
  {
    name: 'Еловый лог',
    width: 5.7,
    speed: 60,
    wear: 204,
    points: [
      ford,
      [102, 1845],
      [-25, 1930],
      [-77, 2010],
      [-39, 2115],
      clearing,
      [141, 2340],
      [168, 2460],
      [274, 2550],
      ridge,
    ],
  },
  {
    name: 'Дорога к приюту',
    width: 5.6,
    speed: 50,
    wear: 222,
    points: [ridge, [384, 2780], [520, 2830], [612, 2890], [594, 2955], [470, 3005], summit],
  },
  {
    name: 'Ручейный тракт',
    width: 6.3,
    speed: 70,
    wear: 172,
    points: [hollow, [753, 2222], [842, 2180], [910, 2065], fork],
  },
  {
    name: 'Ольховая падь',
    width: 5.8,
    speed: 60,
    wear: 218,
    points: [ford, [251, 1920], [452, 2010], [577, 2060], [620, 2200], hollow],
  },
]

export function northNodes(first: number) {
  const knots = new Map<XY, number[]>([
    [cape, [18, 4]],
    [pass, [15, 17]],
  ])
  for (const [i, road] of northRoads.entries())
    for (const [k, p] of road.points.entries()) {
      const node = knots.get(p)
      if (node) node.push(first + i)
      else knots.set(p, [first + i, k])
    }
  return [...knots.values()].filter((node) => node.length > 2)
}

// Four extra rows of 384 m terrain tiles. The backdrop uses this exact seam.
export const terrainNorth = 3456

// Preserve the old pass and cape, including their crossfall. The western
// approach leaves the coast before gaining height on the switchbacks.
export function forestHeight(x: number, z: number, original: number) {
  const u = Math.max(0, Math.min(1, (-x - 430) / 290))
  const coast = u * u * (3 - 2 * u)
  const start = 1490 - 235 * coast
  if (z <= start) return original
  const t = Math.min(1, (z - start) / (645 - 310 * coast))
  const north = z - 1600
  const elevation =
    56 +
    north * 0.063 +
    12 * Math.sin(x * 0.0042 + z * 0.0021) +
    7 * Math.cos(z * 0.0065 - x * 0.002) +
    3 * Math.sin(x * 0.008 + z * 0.008)
  return original + (elevation - original) * t * t * (3 - 2 * t)
}
