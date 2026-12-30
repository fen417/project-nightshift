import {
  bindCourse,
  measureGate,
  finishStation,
  onCoursePavement,
  gateInside,
  timingStations,
  type CourseGate,
} from './raceGates'
export type { CourseGate } from './raceGates'
import type { StreetPattern } from './raceTraffic'
import { streetSegments, type StreetTurn } from './streetCourses'
import { Drag, strip, type Closure } from './drag'
import { dragTraffic, type DragCourse } from './dragTraffic'
import { styles, aliases } from './challenges'
import type { Car, Input } from './physics'
import { angle, clamp, connections, mod, ring, roads, Road } from './roads'
export const kinds = {
  sprint: 'Спринт',
  drag: 'Драг',
  circuit: 'Кольцо',
  time: 'На время',
  drift: 'Дрифт',
  checkpoint: 'Контрольные точки',
  knockout: 'Выбывание',
  trap: 'Радары',
  highway: 'Шоссе',
  duel: 'Дуэль',
}
export type Kind = keyof typeof kinds
export interface Event {
  /** A versioned network-only course; career physics and records are unchanged. */
  networkEdition?: true
  /** Endurance events keep the full career lap count in the default lobby. */
  marathon?: true
  /** Local career district match, never a network event ID. */
  crown?: true
  /** An optional street meeting, never a district qualification win. */
  lumen?: true
  /** Free entry in the northern forest series. */
  north?: true
  title: string
  kind: Kind
  start: number
  length: number
  target: number
  reward: number
  area: number
  dragCourse?: DragCourse
  closures?: Closure[]
  laps?: number
  route?: Road
  fork?: ReturnType<typeof raceFork>
  traffic?: StreetPattern
}
export function optionalRace(e: Event) {
  return !!(e.lumen || e.north)
}
// The career and the local starting grid must agree on which events
// actually put a district rival on the road.
export function rivalCount(event: Event) {
  if (event.kind === 'duel') return 1
  return ['drag', 'sprint', 'circuit', 'knockout', 'highway'].includes(event.kind) ? 3 : 0
}
export type Segment = [number, number, number]
const authoredSegments = new WeakMap<Road, readonly Segment[]>()
export const courseSegments = (road: Road): readonly Segment[] | undefined => authoredSegments.get(road)
const k = (id: number, knot: number) => roads[id].knots[knot]
const end = (id: number) => roads[id].length

// Round junctions on the road surface, including the seam of a closed lap.
// One route is used for the atlas, gates, opponents, GPS and replay.
export function course(loop: boolean, ...segments: Segment[]) {
  const path: [number, number][] = []
  const corners: number[] = []
  const arm: number[] = []
  for (const [id, from, to] of segments) {
    const n = Math.ceil(Math.abs(to - from) / 16)
    if (path.length) corners.push(path.length - 1)
    for (let i = 0; i <= n; i++) {
      if (i === 0 && path.length) continue
      const p = roads[id].at(from + ((to - from) * i) / n)
      path.push([p.x, p.z])
      if (i > 0) arm.push(id)
    }
  }
  if (loop) {
    path.pop()
    corners.push(0)
  }
  for (const j of corners) {
    const a = path.at(j - 1)!,
      b = path[j],
      c = path[(j + 1) % path.length]
    path[j] = [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4]
  }
  const built = bindCourse(new Road(path, loop, 8), arm, 8)
  authoredSegments.set(built, segments.map(s => [...s] as Segment))
  return built
}
const route = (...parts: Segment[]) => course(false, ...parts)
const circuit = (...parts: Segment[]) => course(true, ...parts)
// For point-to-point races the longer online finish lies further along
// the same road. The distance is measured after smoothing all junctions.
function streetRun(start: number, length: number, from: number, ...turns: StreetTurn[]) {
  const road = route(...streetSegments(from, ...turns))
  if (start + length * 2 + 22 > road.length) throw Error('Course runs out of road at ' + from)
  return { start, length, route: road }
}
function streetLoop(start: number, laps: number, from: number, ...turns: StreetTurn[]) {
  if (turns.at(-1)?.[1] !== from) throw Error('Missing closing junction ' + from)
  const road = circuit(...streetSegments(from, ...turns))
  return { start, length: laps * road.length, route: road, ...(laps > 1 ? { laps } : {}) }
}
const meridian = route([0, 147, k(0, 4)], [2, 0, end(2)], [8, end(8), 0], [4, k(4, 3), k(4, 4)])
// The city speed traps cross the market, courier lane and Meridian before
// returning to the fast stretch. Leave the original sprint its own grid.
const pulse = route([5, 412, k(5, 2)], [6, 0, end(6)], [9, 0, end(9)], [2, k(2, 3), 0], [0, k(0, 4), 1000])
const transit = route([0, 581, k(0, 10)], [1, end(1), 0], [0, k(0, 1), -510])
const docks = circuit([0, k(0, 18), end(0) + k(0, 13)], [4, 0, end(4)])
const ferry = route([0, 1810, end(0) + k(0, 2)], [5, end(5), k(5, 2)], [10, 0, k(10, 4)])
const lights = route([10, 0, end(10)], [3, k(3, 1), k(3, 3)], [7, 0, end(7)])
const copper = route([12, 0, end(12)], [10, k(10, 2), k(10, 6)])
const lagoon = circuit([14, 0, end(14)], [10, k(10, 7), k(10, 2)], [12, end(12), k(12, 3)])
const cape = route([14, 0, k(14, 13)], [18, 0, end(18)])
const uplink = route([15, 800, k(15, 19)], [19, 0, end(19)], [16, k(16, 6), 1370])
const observatory = circuit([15, 0, end(15)], [3, k(3, 2), k(3, 1)], [10, end(10), k(10, 9)])
const terminal = circuit([16, 0, end(16)], [3, k(3, 9), k(3, 5)])
const rollingMill = route([17, 429, k(17, 16)], [21, 0, end(21)])
// Four long events cross the original district lines. The outer circuit
// takes in all four approaches and never visits a junction twice.
const descent = route([19, 514, 0], [15, k(15, 19), end(15)])
const perimeterLegs: Segment[] = [
  [17, k(17, 5), k(17, 16)],
  [21, 0, end(21)],
  [14, k(14, 3), k(14, 13)],
  [18, 0, end(18)],
  [15, k(15, 4), k(15, 19)],
  [19, 0, end(19)],
  [16, k(16, 6), k(16, 18)],
  [20, 0, end(20)],
]
const perimeter = circuit(...perimeterLegs)

// Measure each physical branch once and map it to the main road's existing
// timing sectors. Before the split and after the merge, progress, gates and
// finish order keep their original meaning. The network uses the primary path.
function raceFork(
  main: Road,
  bypass: Road,
  from: number,
  to: number,
  names: [string, string],
  driver = 1,
  narrow = false,
) {
  const a = bypass.nearest(main.at(from)).s
  const b = bypass.nearest(main.at(to)).s
  const prefix = from / a,
    middle = (to - from) / (b - a),
    suffix = (main.length - to) / (bypass.length - b)
  if (![prefix, middle, suffix].every((x) => Number.isFinite(x) && x > 0))
    throw Error('Invalid branch intervals')
  bypass.remapProgress(main.length, s =>
    s < a ? s * prefix : s <= b ? from + (s - a) * middle : to + (s - b) * suffix,
  )
  const arrow = (road: Road) => {
    const turn = angle(road.at(from + 24).yaw - main.at(from - 14).yaw)
    return Math.abs(turn) < 0.32 ? '↑' : turn < 0 ? '↰' : '↱'
  }
  return {
    from,
    to,
    bypass,
    names,
    driver,
    narrow,
    sign: arrow(main) + ' ' + names[0] + '　' + arrow(bypass) + ' ' + names[1],
  }
}
const atNode = (node: number, road: number) => connections[node].find((x) => x.ri === road)!.s
const onCourse = (course: Road, node: number) => {
  const q = connections[node][0]
  return course.nearest(roads[q.ri].at(q.s)).s
}
// A novice can stay on the boulevard. The compact direct arc is shorter
// but requires two almost right-angle turns: a missed braking point costs time.
const firstFork = raceFork(
  ring,
  circuit([0, 0, atNode(0, 0)], [1, 0, end(1)], [0, atNode(2, 0), end(0)]),
  atNode(0, 0),
  atNode(2, 0),
  ['Бульвар', 'Короткая дуга'],
  2,
)
// The embankment saves about 435 m against the fast coast road, but has
// tighter entries and rejoins on the climb. Give a trailer the tactical line.
const quayFork = raceFork(
  perimeter,
  circuit(
    ...perimeterLegs.slice(0, 2),
    [14, atNode(38, 14), 0],
    [12, atNode(23, 12), end(12)],
    [10, atNode(21, 10), atNode(25, 10)],
    [15, 0, atNode(33, 15)],
    ...perimeterLegs.slice(5),
  ),
  onCourse(perimeter, 38),
  onCourse(perimeter, 32),
  ['Береговое шоссе', 'Медная набережная'],
  2,
  true,
)
// Both branches of Red Quay now join the freight road after the customs
// district. The alternate keeps the same split and merge in world space.
const redQuay = streetRun(67, 2260, 20, [4, 8], [0, 9], [5, 10], [0, 7], [4, 29], [17, 113], [53, 111], [52, 110])
const redBranch = raceFork(
  redQuay.route,
  route(...streetSegments(20, [4, 8], [0, 9], [5, 10], [0, 1], [2, 4], [1, 2], [0, 7],
    [4, 29], [17, 113], [53, 111], [52, 110])),
  onCourse(redQuay.route, 1),
  onCourse(redQuay.route, 2),
  ['Кольцо', 'Меридиан'],
  1,
  true,
)
export const eliminationSeconds = 29
// These ids are also used by profile records, bonus goals, radio messages
// and multiplayer invitations. Append new starts after the original finale.
export const finale = 11
export const events: Event[] = [
  {
    title: 'Первая смена',
    fork: firstFork,
    kind: 'sprint',
    start: 0,
    length: 1465,
    target: 0,
    reward: 3800,
    area: 0,
  },
  {
    title: 'Нулевой меридиан',
    kind: 'time',
    start: 0,
    length: meridian.length - 22,
    route: meridian,
    target: 83,
    reward: 3900,
    area: 0,
  },
  {
    title: 'Пульс города',
    kind: 'trap',
    route: pulse,
    start: 0,
    length: pulse.length - 22,
    target: 73,
    reward: 4200,
    area: 0,
  },
  {
    title: 'Пятый тоннель',
    kind: 'checkpoint',
    start: 0,
    length: transit.length - 22,
    route: transit,
    target: 22,
    reward: 4700,
    area: 1,
  },
  {
    title: 'Вне эфира',
    kind: 'circuit',
    ...streetLoop(95, 2, 5, [0, 2], [1, 0], [0, 12, -1], [6, 11], [10, 96], [47, 99], [10, 17], [3, 5]),
    target: 0,
    reward: 6600,
    area: 1,
  },
  {
    title: 'Скольжение',
    kind: 'drift',
    ...streetRun(65, 1362, 108, [51, 109], [0, 2], [1, 4], [2, 1], [13, 22], [10, 19], [11, 18], [5, 101],
      [48, 100]),
    target: 780,
    reward: 5500,
    area: 1,
  },
  {
    title: 'На один вдох',
    traffic: 'highway',
    kind: 'highway',
    ...streetRun(180, 2151, 33, [19, 34], [16, 27], [3, 5], [0, 8, -1], [4, 29], [17, 36]),
    target: 82,
    reward: 6800,
    area: 2,
  },
  {
    title: 'Глухая зона',
    kind: 'knockout',
    ...streetLoop(65, 1, 7, [0, 6], [3, 28], [16, 35], [20, 36], [17, 29], [4, 15], [8, 3], [0, 7]),
    target: 0,
    reward: 7400,
    area: 2,
  },
  {
    title: 'Точка росы',
    kind: 'time',
    ...streetRun(93, 1708, 27, [3, 5], [0, 10], [5, 94], [46, 91], [14, 23], [12, 30]),
    target: 98,
    reward: 6300,
    area: 2,
  },
  {
    title: 'Красный причал',
    kind: 'sprint',
    ...redQuay,
    fork: redBranch,
    target: 0,
    reward: 8200,
    area: 3,
  },
  {
    title: 'Последний паром',
    kind: 'trap',
    start: 0,
    length: ferry.length - 24,
    route: ferry,
    target: 90,
    reward: 7600,
    area: 3,
  },
  {
    title: 'До рассвета',
    kind: 'duel',
    start: docks.nearest(ring.at(2010)).s,
    length: docks.length * 2,
    route: docks,
    laps: 2,
    target: 0,
    reward: 15800,
    area: 3,
  },
  {
    title: 'Береговой огонь',
    kind: 'sprint',
    start: 412,
    length: lights.length - 434,
    route: lights,
    target: 0,
    reward: 4450,
    area: 0,
  },
  {
    title: 'Зелёная волна',
    kind: 'checkpoint',
    ...streetRun(65, 1109, 24, [14, 31], [18, 32], [15, 25]),
    target: 19,
    reward: 5750,
    area: 1,
  },
  {
    title: 'Выше облаков',
    kind: 'time',
    ...streetRun(251, 1188, 27, [3, 6], [0, 7], [4, 29], [17, 112], [52, 110]),
    target: 73,
    reward: 7200,
    area: 2,
  },
  {
    title: 'Медная дуга',
    kind: 'trap',
    start: 78,
    length: copper.length - 95,
    route: copper,
    target: 84,
    reward: 7950,
    area: 3,
  },
  {
    title: 'Неоновый пирс',
    kind: 'drag',
    start: 1010,
    length: 675,
    dragCourse: 'pier', closures: dragTraffic('pier'),
    route: roads[14],
    target: 0,
    reward: 4650,
    area: 0,
  },
  {
    title: 'Огни Миража',
    traffic: 'freight',
    kind: 'circuit',
    start: 1850,
    length: lagoon.length,
    route: lagoon,
    target: 0,
    reward: 6900,
    area: 0,
  },
  {
    title: 'Семь ветров',
    kind: 'checkpoint',
    start: 595,
    length: cape.length - 617,
    route: cape,
    target: 22,
    reward: 5800,
    area: 0,
  },
  {
    title: 'Горное эхо',
    kind: 'drift',
    ...streetRun(65, 2545, 14, [7, 13], [3, 6], [0, 109], [51, 105], [50, 106], [9, 12], [6, 11], [10, 96],
      [47, 99], [10, 24], [14, 91]),
    target: 1850,
    reward: 7250,
    area: 1,
  },
  {
    title: 'Верхняя частота',
    kind: 'sprint',
    start: 0,
    length: uplink.length - 22,
    route: uplink,
    target: 0,
    reward: 7350,
    area: 1,
  },
  {
    title: 'Полярная орбита',
    kind: 'circuit',
    start: 2840,
    length: observatory.length,
    route: observatory,
    target: 0,
    reward: 9800,
    area: 1,
  },
  {
    title: 'Разрешаю взлёт',
    kind: 'drag',
    start: 1800,
    length: 1260,
    dragCourse: 'runway', closures: dragTraffic('runway'),
    route: roads[16],
    target: 0,
    reward: 7700,
    area: 2,
  },
  {
    title: 'Периметр Вектора',
    traffic: 'airport',
    kind: 'circuit',
    start: 3200,
    length: terminal.length,
    route: terminal,
    target: 0,
    reward: 10500,
    area: 2,
  },
  {
    title: 'Последний рейс',
    kind: 'checkpoint',
    ...streetRun(65, 2562, 35, [16, 28], [3, 17], [10, 24], [14, 90], [45, 88], [46, 91], [14, 38]),
    target: 35,
    reward: 8050,
    area: 2,
  },
  {
    title: 'Форсаж печей',
    kind: 'drag',
    start: 1260,
    length: 870,
    dragCourse: 'foundry', closures: dragTraffic('foundry'),
    route: roads[17],
    target: 0,
    reward: 8500,
    area: 3,
  },
  {
    title: 'Горячий прокат',
    kind: 'sprint',
    start: 0,
    length: rollingMill.length - 22,
    route: rollingMill,
    target: 0,
    reward: 10300,
    area: 3,
  },
  {
    title: 'Пыль карьера',
    kind: 'drift',
    ...streetRun(65, 1518, 111, [52, 110], [17, 37], [21, 59], [31, 56], [28, 41], [38, 67], [33, 68], [39, 82],
      [35, 79], [36, 39], [22, 40]),
    target: 1650,
    reward: 9100,
    area: 3,
  },
  {
    title: 'Променад',
    traffic: 'highway',
    kind: 'highway',
    ...streetRun(93, 2679, 90, [45, 87], [14, 23], [12, 30], [17, 29]),
    target: 68,
    reward: 6350,
    area: 0,
  },
  {
    title: 'Гонка с маяком',
    kind: 'time',
    ...streetRun(251, 3094, 25, [15, 32], [18, 31], [14, 90], [45, 88], [46, 92], [12, 21], [10, 99], [47, 95],
      [12, 20], [4, 8], [0, 12], [9, 16], [2, 4]),
    target: 165,
    reward: 7900,
    area: 1,
  },
  {
    title: 'Горизонт боком',
    kind: 'drift',
    start: 0,
    length: descent.length - 25,
    route: descent,
    target: 2010,
    reward: 8600,
    area: 2,
  },
  {
    title: 'Большое кольцо Лиоры',
    fork: quayFork,
    kind: 'circuit',
    start: 830,
    length: perimeter.length,
    route: perimeter,
    target: 0,
    reward: 24500,
    area: 3,
  },
]
// Road knots rather than hand-drawn waypoints keep the HUD, GPS, stewards and
// physical gate planes on one authored path. -1 means the road's final knot.
type StreetLeg = [road: number, fromKnot: number, toKnot: number]
function cityCourse(loop: boolean, ...legs: StreetLeg[]) {
  const station = (ri: number, knot: number) => knot === -1 ? end(ri) : k(ri, knot)
  const segments = legs.map(([ri, a, b]): Segment => [ri, station(ri, a), station(ri, b)])
  for (const [index, [ri, from, to]] of segments.entries()) {
    if (!Number.isFinite(from + to)) throw Error('Missing Lumen street knot')
    const next = segments[index + 1] ?? (loop ? segments[0] : undefined)
    if (!next) continue
    const p = roads[ri].at(to), q = roads[next[0]].at(next[1])
    if (Math.hypot(p.x - q.x, p.z - q.z) > 0.4) throw Error('Disconnected Lumen course: '+ri+' → '+next[0])
  }
  return course(loop, ...segments)
}
function lumenRace(title: string, kind: Kind, road: Road, start: number, reward: number,
  target = 0, laps = 1): Event {
  return { title, kind, route: road, area: 3, lumen: true, start, reward, target,
    ...(road.loop ? {laps} : {}), length: road.loop ? laps * road.length : road.length - start - 21 }
}
events.push(
  lumenRace('Луч Террас', 'sprint', cityCourse(false, [33,0,-1],[42,1,-1],[23,-1,4],[30,1,-1]), 52, 4900),
  lumenRace('Линия отливки', 'sprint', cityCourse(false, [22,2,-1],[42,2,-1],[44,0,-1],
    [17,13,15],[32,-1,0],[24,-1,1]), 48, 5900),
  lumenRace('До закрытия биржи', 'circuit', cityCourse(true, [24,1,-1],[30,2,0],[22,4,1],[27,0,2]),
    72, 6900, 0, 2),
  lumenRace('Огни партера', 'circuit', cityCourse(true,[34,0,5],[41,1,3],[22,5,2],[38,0,1],
    [33,2,0],[36,1,2]), 205, 6200),
  lumenRace('Каменная лента', 'drift', cityCourse(false,[43,-1,0],[26,-1,0],[22,0,3],[39,0,2],
    [34,3,5]), 38, 5200, 1100),
  lumenRace('Последний трамвай', 'time', cityCourse(false,[35,0,4],[40,-1,0],[30,0,-1],[25,-1,2],
    [31,0,-1],[21,3,4],[43,-1,0]), 62, 5200, 112),
  { ...lumenRace('Четверть до света', 'drag', roads[33], 166, 4200), length: 640,
    dragCourse: 'terraces', closures: dragTraffic('terraces') },
)
// Additional race meetings. IDs are append-only for profiles, GPS and online invitations.
events.push(
  {
    title: 'Часовой пояс', kind: 'circuit', marathon: true, area: 0, reward: 15800, target: 0,
    ...streetLoop(324, 2, 99, [47, 96], [10, 11], [6, 12], [0, 3], [8, 15], [4, 29], [17, 112], [52, 110],
      [17, 37], [21, 38], [14, 23], [12, 21], [10, 99]),
  },
  {
    title: 'Кольцо двух берегов', kind: 'circuit', marathon: true, area: 1, reward: 18400, target: 0,
    ...streetLoop(324, 2, 89, [49, 102], [14, 23], [12, 20], [4, 7], [0, 109], [51, 108], [2, 1], [13, 22],
      [10, 99], [47, 93], [46, 88], [45, 89]),
  },
  {
    title: 'Пари на причале', kind: 'duel', marathon: true, area: 0, reward: 14200, target: 0,
    ...streetLoop(324, 2, 88, [45, 90], [14, 24], [10, 11], [6, 12], [9, 16], [2, 108], [51, 105], [50, 104],
      [1, 2], [0, 9], [5, 94], [46, 88]),
  },
  {
    title: 'Высота Вектора', kind: 'duel', marathon: true, area: 2, reward: 15600, target: 0,
    ...streetLoop(251, 2, 27, [16, 34], [19, 33], [15, 25], [10, 19], [11, 18], [5, 10], [0, 5], [3, 27]),
  },
  {
    title: 'Северный ветер', kind: 'highway', area: 0, reward: 9600, target: 75, traffic: 'highway',
    ...streetRun(54, 3157, 1, [2, 3], [8, 15], [4, 7], [0, 5], [3, 27], [16, 34], [19, 33], [15, 32]),
  },
  {
    title: 'Крыло над городом', kind: 'highway', area: 2, reward: 10900, target: 83, traffic: 'highway',
    ...streetRun(324, 3348, 35, [16, 28], [3, 27], [16, 34], [19, 33], [15, 26], [3, 5], [0, 14, -1]),
  },
  {
    title: 'К последнему сеансу', kind: 'sprint', area: 0, reward: 9400, target: 0,
    ...streetRun(126, 3307, 88, [46, 94], [5, 9], [0, 8], [4, 29], [17, 86], [44, 64], [23, 63], [41, 84],
      [35, 80], [37, 73], [34, 72], [36, 39], [22, 40], [37, 66], [33, 69], [40, 76], [34, 74]),
  },
  {
    title: 'К полюсам', kind: 'sprint', area: 1, reward: 11900, target: 0,
    ...streetRun(180, 3995, 1, [2, 16], [9, 12], [0, 10, 1], [5, 94], [46, 91], [14, 31], [18, 32], [15, 25],
      [10, 17], [3, 28], [16, 35]),
  },
  {
    title: 'От складов до вышки', kind: 'sprint', area: 1, reward: 14500, target: 0,
    ...streetRun(65, 4896, 99, [47, 95], [12, 30], [17, 113], [53, 111], [52, 112], [17, 29], [4, 7], [0, 2],
      [1, 0], [0, 5], [3, 26], [15, 32]),
  },
  {
    title: 'От моста до сцены', kind: 'drift', area: 3, reward: 9400, target: 2100, lumen: true,
    ...streetRun(65, 2731, 63, [23, 46], [28, 56], [31, 59], [21, 38], [14, 23], [12, 20], [4, 8], [0, 9],
      [5, 10], [0, 0], [1, 104], [50, 107], [0, 3], [2, 1], [13, 22], [10, 25], [15, 32]),
  },
  {
    title: 'Снос на взлёте', kind: 'drift', area: 2, reward: 10800, target: 2560,
    ...streetRun(126, 3300, 34, [16, 27], [3, 6], [0, 103], [50, 105], [51, 108], [2, 3], [0, 12], [6, 11],
      [10, 21], [12, 30], [17, 86], [44, 64], [42, 78], [34, 76], [40, 83], [35, 84]),
  },
  {
    title: 'Последний у причала', kind: 'knockout', area: 0, reward: 10800, target: 0,
    ...streetRun(126, 3895, 31, [18, 32], [15, 25], [10, 11], [5, 10], [0, 6], [3, 27], [16, 34], [19, 33],
      [15, 26]),
  },
  {
    title: 'Остаться в эфире', kind: 'knockout', area: 1, reward: 10600, target: 0,
    ...streetRun(180, 3557, 22, [10, 17], [3, 6], [0, 103], [50, 104], [1, 2], [0, 3], [8, 15], [4, 29], [17, 110],
      [52, 111]),
  },
  {
    title: 'Вспышки Люмена', kind: 'trap', area: 3, reward: 6800, target: 63, lumen: true,
    ...streetRun(65, 1901, 77, [34, 74], [38, 41], [28, 56], [25, 55], [27, 40], [37, 80], [35, 79], [36, 39],
      [26, 54], [43, 85], [21, 38], [14, 23], [12, 95]),
  },
  {
    title: 'Блики на воде', kind: 'trap', area: 0, reward: 7900, target: 78,
    ...streetRun(65, 2365, 19, [11, 98], [47, 99], [10, 24], [14, 90], [45, 88], [46, 91], [14, 31], [18, 32]),
  },
  {
    title: 'До смены караула', kind: 'time', area: 2, reward: 11100, target: 194,
    ...streetRun(251, 3918, 35, [20, 36], [17, 29], [4, 8], [0, 10, 1], [5, 101], [48, 100], [10, 24], [14, 31],
      [18, 32], [15, 33]),
  },
  {
    title: 'Хрупкая связь', kind: 'checkpoint', area: 0, reward: 9200, target: 34,
    ...streetRun(65, 2732, 98, [11, 19], [10, 22], [13, 1], [2, 3], [8, 15], [4, 29], [17, 112], [52, 111],
      [53, 113], [17, 30]),
  },
  {
    title: 'Встречный поток', kind: 'drag', area: 0, reward: 7300, target: 0,
    route: roads[10], start: 43, length: 1300,
    dragCourse: 'embankment', closures: dragTraffic('embankment'),
  },
)
// The northern meetings are appended, keeping all previous profile and room IDs.
// Point-to-point courses continue beyond the solo finish for the online edition.
export const firstNorthEvent = events.length
const forest = { area: 1, north: true } as const
events.push(
  {
    ...forest, title: 'От мыса до вышки', kind: 'sprint', reward: 7700, target: 0,
    ...streetRun(185, 2690, 114, [54, 119], [55, 122], [56, 115]),
  },
  {
    ...forest, title: 'Прямая у вышки', kind: 'drag', reward: 5100, target: 0,
    route: roads[55], start: 221, length: 745,
    dragCourse: 'ridge', closures: dragTraffic('ridge'),
  },
  {
    ...forest, title: 'Кольцо лесника', kind: 'circuit', reward: 12900, target: 0,
    ...streetLoop(410, 2, 125, [60, 127], [58, 117], [54, 116], [57, 125]),
  },
  {
    ...forest, title: 'Три шпильки', kind: 'drift', reward: 6900, target: 1450,
    ...streetRun(118, 1930, 119, [61, 127], [60, 125], [57, 124]),
  },
  {
    ...forest, title: 'До отбоя', kind: 'time', reward: 6400, target: 105,
    ...streetRun(137, 1950, 126, [62, 131], [63, 120], [55, 122], [56, 115]),
  },
  {
    ...forest, title: 'Частота лесопилки', kind: 'checkpoint', reward: 7800, target: 34,
    ...streetRun(355, 2200, 116, [57, 126], [65, 129], [64, 123], [56, 122], [55, 119]),
  },
  {
    ...forest, title: 'Кедровый отсев', kind: 'knockout', reward: 9200, target: 0,
    ...streetRun(190, 2910, 121, [59, 118], [54, 117], [58, 122], [56, 115]),
  },
  {
    ...forest, title: 'Засечка на просеке', kind: 'trap', reward: 6700, target: 88,
    ...streetRun(205, 2010, 122, [58, 117], [54, 119], [55, 121]),
  },
  {
    ...forest, title: 'Ход на перевал', kind: 'highway', reward: 8700, target: 80, traffic: 'highway',
    ...streetRun(347, 2540, 115, [56, 122], [55, 119], [54, 114]),
  },
  {
    ...forest, title: 'У ручья', kind: 'duel', marathon: true, reward: 9900, target: 0,
    ...streetLoop(250, 2, 129, [64, 123], [56, 122], [58, 129]),
  },
)
export const districts = [
  {
    name: 'Сити',
    rival: aliases[0],
    car: 1,
    bio: 'Диспетчер ночной доставки. Любит поздно тормозить.',
    message: 'Следи за линией на карте. Шесть разных побед в Сити, минимум две с соперниками, и мы встретимся на дуэли за частоту Северной линии.',
  },
  {
    name: 'Северная линия',
    rival: aliases[1],
    car: 2,
    bio: 'Механик подземки. Проходит дуги в заносе.',
    message: 'Кто-то глушит наш канал. Выиграй шесть разных стартов на линии, минимум два с соперниками. Тогда встретимся у депо.',
  },
  {
    name: 'Сосновый кряж',
    rival: aliases[2],
    car: 5,
    bio: 'Бывшая раллистка. Входит в поворот по внешней.',
    message: 'Сигнал идёт от доков. На кряже туман, заходи шире. Шесть разных побед, из них две с соперниками, откроют нашу дуэль за код от портовой сети.',
  },
  {
    name: 'Порт Оникс',
    rival: aliases[3],
    car: 6,
    bio: 'Основатель лиги. Атакует на выходе из поворота.',
    message:
      'Город заговорит снова, если выиграешь шесть разных заездов у порта, минимум два с соперниками. Потом мы с тобой. Два круга без остановки.',
  },
]
export function goal(e: Event) {
  if (e.fork === firstFork)
    return 'Бульвар идёт прямо. На Короткой дуге раньше тормози перед двумя крутыми поворотами. Обе дороги ведут к финишу.'
  if (e.fork === quayFork)
    return 'Береговое шоссе шире. Медная набережная короче примерно на 435 м, но требует точного входа в повороты. Финишируй первым.'
  if (e.fork)
    return (
      'На развилке выбирай ' +
      e.fork.names.join(' или ') +
      '. Финишируй первым.'
    )
  switch (e.kind) {
    case 'drag':
      return (
        'Переключай передачи в зелёной зоне. Нажимай влево или вправо для смены полосы. ' +
        'Красным отмечено ближайшее препятствие, жёлтым — следующее.'
      )
    case 'drift':
      if (e.networkEdition) return 'Побеждает пилот с наибольшим числом очков. После первого финиша у остальных есть 20 секунд набрать очки. Входи в занос рулём и газом или коротким ручником; для выхода отпусти газ и поверни руль в сторону заноса.'
      return (
        'Набери ' +
        e.target +
        ' очков в заносах и финишируй. Входи в занос рулём и газом или коротким ручником. Для выхода отпусти газ и поверни руль в сторону заноса. Связывай заносы за 2,5 с для множителя до ×3.'
      )
    case 'checkpoint':
      return 'На старте ' + e.target + ' с. Каждые ворота дают ещё 3,35 с. Успей до нуля.'
    case 'trap':
      return 'Радары автоматически замеряют скорость по пути. Средний результат должен быть не ниже ' + e.target + ' км/ч.'
    case 'time':
      return 'Доберись до финиша за ' + e.target + ' с.'
    case 'knockout':
      return 'Каждые ' + eliminationSeconds + ' с выбывает последний. Продержись до конца и финишируй.'
    case 'circuit':
      if (e.north) return 'Пройди два круга через Петли лесника и обойди трёх соперников.'
      return e.laps === 2
        ? 'Обойди трёх соперников за два круга по Лиоре.'
        : 'Заверши полный круг впереди трёх соперников.'
    case 'duel':
      return e === events[finale] || e.crown
        ? 'Обойди Вегу за два круга. Победа вернёт эфир Лиоре.'
        : 'Два круга один на один. Финишируй первым.'
    case 'highway':
      return (
        'Учитывай встречный и попутный транспорт. Финишируй первым со средней скоростью от ' +
        e.target +
        ' км/ч за всю дистанцию.'
      )
    default:
      return 'Следуй по трассе и финишируй первым.'
  }
}
export class Drift {
  private sliding = false
  distance = 0
  chain = 0
  best = 0
  remaining = 0
  get multiplier() {
    return 1 + Math.min(8, Math.floor(this.distance / 8)) * 0.25
  }
  end() {
    this.sliding = false
    this.distance = 0
    this.chain = 0
    this.remaining = 0
  }
  tick(car: Car, dt: number, metres: number, forward: number) {
    if (car.impact > 0.15 || forward < 0) {
      this.end()
      return 0
    }
    if (this.remaining > 0) {
      this.remaining = Math.max(0, this.remaining - dt)
      if (!this.remaining) this.end()
    }
    // A shallow weave never starts a drift, even at motorway speeds. Allow
    // some straightening before exiting, without resetting the chain timer.
    const slip = Math.atan2(Math.abs(car.lateral), Math.abs(car.speed))
    this.sliding = car.speed > 0 && forward > 6 && slip >= ((this.sliding ? 5.5 : 8) * Math.PI) / 180
    if (car.impact > 0.015 || !this.sliding || metres <= 0) return 0
    // Only count fresh road. Reward a controlled angle, not a spin.
    const travelled = Math.min(forward * dt, metres)
    const speed = Math.min(36, Math.hypot(car.speed, car.lateral))
    const gain = 2 * Math.min(slip, Math.PI / 4) * travelled * speed * this.multiplier
    this.chain += gain
    this.best = Math.max(this.best, this.chain)
    this.distance += travelled
    this.remaining = 2.5
    return gain
  }
}
// Local authoring datum for the marker mesh only, never a gameplay limit.
export const gateRadius = 9.53
export class Run {
  private marker?: CourseGate
  drift?: Drift
  drag?: Drag
  time = 0
  gate = 0
  progress = 0
  score = 0
  peak = 0
  finishSpeed = 0
  hits = 0
  resets = 0
  splits: number[] = []
  traps: number[] = []
  laps: number[] = []
  private lastLap = 0
  private farthest = 0
  private contact = false
  private clockError = 0
  private previousX?: number
  private previousZ = 0
  // Set by the local starting grid. Traffic, police, ghosts and network grids are not career rivals.
  careerRivals = 0
  finishFraction = 1
  done = false
  failed = false
  limit: number
  gates: number[]
  last = 0
  stall = 0
  position = 1
  private alternateBranch = false
  get alternate() {
    return this.alternateBranch
  }
  set alternate(value: boolean) {
    // Replays may rewind across a fork without crossing a new timing line;
    // a gate with the same canonical progress still has a different pose.
    if (this.alternateBranch !== value) this.marker = undefined
    this.alternateBranch = value
  }
  constructor(
    public event: Event,
    readonly local = false,
    readonly online = false,
  ) {
    if (event.kind === 'drift') this.drift = new Drift()
    if (event.kind === 'drag') this.drag = new Drag(event)
    this.gates = timingStations(event.length, event.laps)
    this.limit = event.target
  }
  // Keep the original split indices for records, radar scoring, recovery,
  // replay and network timing. Only checkpoint races require intermediate
  // crossings. Everywhere else the next physical line ends a lap or a race.
  get lineIndex() {
    if (this.event.kind === 'checkpoint') return this.gate
    const sectors = this.gates.length / (this.event.laps ?? 1)
    return (Math.floor(this.gate / sectors) + 1) * sectors - 1
  }
  get next() {
    return this.gates[this.lineIndex] ?? this.event.length
  }
  get intermediate() {
    return this.event.kind === 'checkpoint' && this.gate < this.gates.length - 1
  }
  get route() {
    return this.alternate && this.fork ? this.fork.bypass : (this.event.route ?? ring)
  }
  get fork() {
    return this.local ? this.event.fork : undefined
  }
  get forkDistance() {
    if (!this.fork) return Infinity
    const road = this.event.route ?? ring
    const at = this.fork.from - this.event.start
    return (road.loop ? mod(at, road.length) : at) - this.progress
  }
  // At a shallow fork an outside line can stay nearer the main road for
  // several car lengths. Follow the actual exit, not a short trigger window.
  private enterFork(car: Car) {
    const fork = this.fork
    if (!fork || this.forkDistance > 35 || this.forkDistance < -105) return
    const road = this.event.route ?? ring
    const side = fork.bypass.nearest(car), main = road.nearest(car)
    // Driving along the outside of a boulevard briefly puts the car closer
    // to the crossing bypass. Switch only when actually moving down its arm.
    const heading = car.yaw + Math.atan2(car.lateral, car.speed)
    const entering = (path: Road, { s, d }: ReturnType<Road['nearest']>) =>
      s > fork.from + 2 && s < Math.min(fork.to, fork.from + 115) &&
      Math.cos(heading - path.heading(s)) > 0.5 && onCoursePavement(path, s, car, d)
    if (side.d + 1.25 < main.d && entering(fork.bypass, side)) this.alternate = true
    else if (main.d + 1.25 < side.d && entering(road, main)) this.alternate = false
  }
  // Narrow cut-throughs and full-width boulevards share one gate model.
  // The renderer and the timing line both use the clear width at this gate.
  checkpoint(at = this.next) {
    if (this.marker?.at !== at)
      this.marker = measureGate(this.route, this.event.start, at, finishStation(at, this.event.length, this.event.laps))
    return this.marker
  }
  // Splits are measurements, not mandatory pass points. Keep a small run-up
  // to a missed line and never put a car on a drag obstacle after a reset.
  get recoveryStation() {
    if (this.event.kind === 'checkpoint' || this.drag) return Math.max(0, this.last - 3)
    return Math.max(0, Math.max(this.progress, this.last) - 8)
  }
  get respawn() {
    return this.route.at(this.event.start + this.recoveryStation, this.drag ? strip[this.drag.lane] : 0)
  }
  recover() {
    if (this.done) return
    this.drift?.end()
    this.drag?.recover(this.recoveryStation, this.time)
    this.previousX = undefined
    this.progress = this.recoveryStation
    this.stall = 0
    this.contact = false
    this.resets++
  }
  // Test the swept centre of the car
  // against the line, including lateral motion while the car is sliding.
  private crossing(car: Car, dt: number) {
    const gate = this.checkpoint()
    const sin = Math.sin(gate.yaw),
      cos = Math.cos(gate.yaw)
    const x = car.x - gate.x,
      z = car.z - gate.z
    const ahead = x * sin + z * cos
    // A network racer may cross rear-first. The signed velocity in tick()
    // and swept direction below still require movement along the course.
    // Preserve the legacy local/career reverse restriction.
    if (ahead < -1e-7 || car.speed === 0 || (!this.online && car.speed < 0)) return false
    if (this.previousX === undefined) return false
    const dx = car.x - this.previousX
    const dz = car.z - this.previousZ
    const travel = dx * sin + dz * cos
    const jump = Math.hypot(dx, dz)
    // Reject a transverse side-street pass and a relocation across the
    // map. A genuine speed run may cross the whole old 6m envelope in a tick.
    if (travel <= jump * 0.22 || ahead - travel > 1e-7 || jump > Math.max(8, dt * 145 + 2)) return false
    const beyond = clamp(ahead / travel)
    const side = (x - beyond * dx) * cos - (z - beyond * dz) * sin
    if (!gateInside(gate, side)) return false
    if (this.lineIndex + 1 === this.gates.length) this.finishFraction = 1 - beyond
    return true
  }
  private split(forward: number) {
    this.last = this.gates[this.gate++]
    this.splits.push(this.time)
    if (this.event.kind === 'trap') {
      this.traps.push(Math.max(0, forward) * 3.6)
      const total = this.traps.reduce((sum, speed) => sum + speed, 0)
      this.score = Math.round((total / this.gate) * 1e9) / 1e9
    }
  }
  tick(car: Car, dt: number) {
    if (this.done) return
    // Compensated addition keeps centisecond deadlines inclusive (e.g. 20.35 s).
    const delta = dt - this.clockError
    const now = this.time + delta
    this.clockError = now - this.time - delta
    this.time = now
    const e = this.event
    if ((e.kind === 'time' || e.kind === 'checkpoint') && this.time > this.limit + 1e-9) {
      this.done = this.failed = true
      return
    }
    const kmh = Math.hypot(car.speed, car.lateral) * 3.6
    this.peak = Math.max(this.peak, kmh)
    if (car.impact > 0.15 && !this.contact) this.hits++
    this.contact = car.impact > 0.015
    if (this.fork) this.enterFork(car)
    const nearest = this.route.nearest(car)
    let local = !this.route.loop
      ? nearest.s - e.start
      : this.last +
        mod(nearest.s - e.start - this.last + this.route.length / 2, this.route.length) -
        this.route.length / 2
    if (this.drag) {
      this.drag.check(local, nearest.lane, this.time, car)
      if (this.drag.failure) {
        this.failed = this.done = true
        return
      }
    }
    const along = (yaw: number) => Math.cos(car.yaw - yaw) * car.speed - Math.sin(car.yaw - yaw) * car.lateral
    let forward = along(this.route.at(nearest.s).yaw)
    // Check the swept plane before the progress envelope: an outside lane,
    // a banked apex or a high-speed sample just past the post is still valid.
    const window = Math.max(32, Math.min(75, dt * 145 + 2))
    const lineIndex = this.lineIndex
    const line = this.next
    // At the outer edge of a wide finish, nearest() can snap to another
    // visit to the same intersection (e.g. the online Copper Arc). Keep
    // timing on this plane only if the driver's prior progress has already
    // reached its approach and the vehicle is physically in the opening.
    if (Math.abs(this.progress - line) < window && Math.abs(local - line) >= window &&
        finishStation(line, e.length, e.laps)) {
      const g = this.checkpoint(), dx = car.x - g.x, dz = car.z - g.z
      const sin = Math.sin(g.yaw), cos = Math.cos(g.yaw), longitudinal = dx * sin + dz * cos
      if (Math.abs(longitudinal) < 20 && gateInside(g, dx * cos - dz * sin))
        local = line + longitudinal
    }
    // A crossing street can project several kilometres further along the
    // same loop. Never promote a driver there. Allow rounded junctions,
    // short cuts across an apex and the stretched scales of legal detours.
    const reachable = local <= Math.max(this.progress, this.last) + Math.max(50, dt * 290 + 2)
    const nearGate = reachable && Math.abs(local - line) < window
    // The opposite arm of a hairpin can be nearer to the outside wheels.
    // At the line use its own timing direction, not that other arm.
    const gateForward = nearGate ? along(this.checkpoint().yaw) : 0
    const crossed = nearGate && gateForward > 0 && this.crossing(car, dt)
    // Preserve the original radar/score measurement along the road beneath
    // the car, except when nearest() has mistaken the opposing hairpin arm.
    if (crossed && forward <= 0) forward = gateForward
    if (crossed || (reachable && onCoursePavement(this.route, nearest.s, car, nearest.d))) {
      this.progress = crossed ? line : clamp(local, this.last - 20, line - 0.001)
      // No points for oscillating or repeatedly driving the same stretch after a reset.
      if (this.drift) this.score += this.drift.tick(car, dt, this.progress - this.farthest, forward)
      this.farthest = Math.max(this.farthest, this.progress)
      // A sector is a timestamp, with no posts or width test. Cover any
      // skipped by a bend, a bypass or a projection across a wide junction.
      while (this.gate < lineIndex && this.gates[this.gate] <= this.progress) this.split(forward)
      if (crossed) {
        this.split(forward)
        if (
          (e.kind === 'circuit' || e.kind === 'duel') &&
          this.gate % (this.gates.length / (e.laps ?? 1)) === 0
        ) {
          this.laps.push(this.time - this.lastLap)
          this.lastLap = this.time
        }
        if (e.kind === 'checkpoint' && this.gate < this.gates.length)
          this.limit = Math.round((this.limit + 3.35) * 100) / 100
        if (this.gate >= this.gates.length) {
          this.done = true
          this.finishSpeed = kmh
        }
      }
    } else this.drift?.end()
    if (this.done && e.kind === 'highway' && (e.length / this.time) * 3.6 < e.target) this.failed = true
    if (this.done && (e.kind === 'trap' || (e.kind === 'drift' && !this.online)) && this.score < e.target) this.failed = true
    this.previousX = car.x
    this.previousZ = car.z
    this.stall = !reachable || forward < 2 || local > this.next + 6 ? this.stall + dt : 0
  }
}
// Validate gates first. Same-tick finishes are decided by the intersection
// along that step, independently of which seat was simulated first.
export function standings(a: Run, b: Run) {
  if (a.failed !== b.failed) return a.failed ? 1 : -1
  if (a.failed && a.event.kind === 'knockout') return b.time - a.time
  // Online scored races compare real points/radar speed, not finish order.
  // Live ranks include a racer still on course even after a lower scorer finishes.
  if (a.online && (a.event.kind === 'drift' || a.event.kind === 'trap')) {
    const score = b.score - a.score
    if (score) return score
  }
  return (
    Number(b.done) - Number(a.done) ||
    b.gate - a.gate ||
    b.progress - a.progress ||
    a.time - b.time ||
    a.finishFraction - b.finishFraction ||
    a.position - b.position
  )
}
export function autopilot(
  car: Car,
  run: Run,
  index: number,
  pace = 1,
  driver?: (typeof styles)[number],
): Input {
  if (run.drag) return run.drag.drive(car, run.progress, run.time, index, pace)
  const road = run.route.nearest(car),
    s = road.s,
    v = Math.abs(car.speed)
  const technical =
    !!run.event.route || (run.alternate && !!run.fork && s > run.fork.from - 95 && s < run.fork.to + 20)
  const bend = angle(run.route.at(s + 35).yaw - run.route.at(s + 5).yaw)
  const corner = Math.abs(angle(run.route.at(s + 29).yaw - run.route.at(s - 7).yaw))
  const lane = ([-4.8, 4.6, -1.8, 1][index] ?? 0) + clamp(bend * 3, -1, 1) * (driver?.apex ?? 0) * 2.2
  pace *= driver?.pace ?? 1
  // Tight joins need a lower entry speed and room to unwind the wheel.
  const tighten = technical ? clamp((corner - 0.45) / 0.62) : 0
  const aim = run.route.at(s + clamp(6 + v * 0.42, 7, 25) * (1 - 0.22 * tighten), lane * (1 - 0.74 * tighten))
  const error = angle(Math.atan2(aim.x - car.x, aim.z - car.z) - car.yaw)
  const steer = clamp((error - (car.lateral / Math.max(10, v)) * 0.22) * (0.9 + 0.00165 * v * v), -1, 1)
  let target = clamp(34 + index * 1.25 + run.event.area * 3, 30, car.spec.max / 3.6) * pace
  for (let i = 0; i < 7; i++) {
    const at = s + i * 13
    const curve = Math.abs(angle(run.route.at(at + 20).yaw - run.route.at(at).yaw)) / 20
    target = Math.min(
      target,
      Math.sqrt(
        ((technical ? 4.9 : 6.8) * car.spec.grip) / Math.max(0.001, curve) +
          i * 13 * (technical ? 9 : 12) * (driver?.brake ?? 1),
      ) * Math.min(1, pace),
    )
  }
  if (technical)
    for (let i = 0; i < 8; i++) {
      const at = s + i * 10
      const turn = Math.abs(angle(run.route.at(at + 19).yaw - run.route.at(at - 2).yaw))
      if (turn > 0.65) target = Math.min(target, Math.sqrt(57 / turn + i * 69) * Math.min(1, pace))
    }
  if (road.d > 7) target *= 0.66
  return {
    gas: clamp((target - v) * 0.42) * Math.min(1, pace * 0.8),
    brake: clamp((v - target) * 0.28),
    hand:
      !!driver?.hand &&
      v > 16 &&
      v > target &&
      Math.abs(bend) > 0.42 &&
      Math.abs(steer) > 0.36 &&
      Math.abs(car.lateral) < 1.2 &&
      run.time % 2.4 < driver.hand,
    steer,
  }
}
