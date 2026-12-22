import { closest } from './roadGraph'
import { Drag, strip, type Closure } from './drag'
import { styles, aliases } from './challenges'
import type { Car, Input } from './physics'
import { angle, clamp, mod, ring, width, roads, Road, type Pose } from './roads'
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
  title: string
  kind: Kind
  start: number
  length: number
  target: number
  reward: number
  area: number
  closures?: Closure[]
  laps?: number
  route?: Road
}
type Segment = [number, number, number]
const k = (id: number, knot: number) => roads[id].knots[knot]
const end = (id: number) => roads[id].length

// Round junctions on the road surface, including the seam of a closed lap.
// One route is used for the atlas, gates, opponents, GPS and replay.
function course(loop: boolean, ...segments: Segment[]) {
  const path: [number, number][] = []
  const corners: number[] = []
  for (const [id, from, to] of segments) {
    const n = Math.ceil(Math.abs(to - from) / 16)
    if (path.length) corners.push(path.length - 1)
    for (let i = 0; i <= n; i++) {
      if (i === 0 && path.length) continue
      const p = roads[id].at(from + ((to - from) * i) / n)
      path.push([p.x, p.z])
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
  return new Road(path, loop, 8)
}
const route = (...parts: Segment[]) => course(false, ...parts)
const circuit = (...parts: Segment[]) => course(true, ...parts)
const meridian = route([0, 147, k(0, 4)], [2, 0, end(2)], [8, end(8), 0], [4, k(4, 3), k(4, 4)])
// The city speed traps cross the market, courier lane and Meridian before
// returning to the fast stretch. Leave the original sprint its own grid.
const pulse = route([5, 412, k(5, 2)], [6, 0, end(6)], [9, 0, end(9)], [2, k(2, 3), 0], [0, k(0, 4), 1000])
const transit = route([0, 581, k(0, 10)], [1, end(1), 0], [0, k(0, 1), -510])
const ridge = route([0, 1380, k(0, 15)], [2, end(2), 0], [0, k(0, 4), 1180])
const glassRoute = route([13, 184, 0], [2, 0, end(2)], [8, end(8), 0])
const belt = circuit([0, k(0, 9), end(0) + k(0, 5)], [3, 0, end(3)])
const docks = circuit([0, k(0, 18), end(0) + k(0, 13)], [4, 0, end(4)])
const ferry = route([0, 1810, end(0) + k(0, 2)], [5, end(5), k(5, 2)], [10, 0, k(10, 4)])
const lights = route([10, 0, end(10)], [3, k(3, 1), k(3, 3)], [7, 0, end(7)])
const clouds = route([3, 0, end(3)], [0, k(0, 9), k(0, 13)])
const copper = route([12, 0, end(12)], [10, k(10, 2), k(10, 6)])
const lagoon = circuit([14, 0, end(14)], [10, k(10, 7), k(10, 2)], [12, end(12), k(12, 3)])
const cape = route([14, 0, k(14, 13)], [18, 0, end(18)])
const uplink = route([15, 800, k(15, 19)], [19, 0, end(19)], [16, k(16, 6), 1370])
const observatory = circuit([15, 0, end(15)], [3, k(3, 2), k(3, 1)], [10, end(10), k(10, 9)])
const terminal = circuit([16, 0, end(16)], [3, k(3, 9), k(3, 5)])
const approach = route([16, 3980, end(16)], [3, k(3, 9), k(3, 5)], [16, 0, 935])
const rollingMill = route([17, 429, k(17, 16)], [21, 0, end(21)])
const quarry = route([17, 2200, k(17, 16)], [21, 0, end(21)])
// Four long events cross the original district lines. The outer circuit
// takes in all four approaches and never visits a junction twice.
const seafront = route([11, 119, end(11)], [10, k(10, 5), k(10, 7)], [14, end(14), 740])
const beacon = route([18, 766, 0], [14, k(14, 13), 0], [12, k(12, 3), 130])
const descent = route([19, 514, 0], [15, k(15, 19), end(15)])
const perimeter = circuit(
  [17, k(17, 5), k(17, 16)],
  [21, 0, end(21)],
  [14, k(14, 3), k(14, 13)],
  [18, 0, end(18)],
  [15, k(15, 4), k(15, 19)],
  [19, 0, end(19)],
  [16, k(16, 6), k(16, 18)],
  [20, 0, end(20)],
)
export const eliminationSeconds = 29
// These ids are also used by profile records, bonus goals, radio messages
// and multiplayer invitations. Append new starts after the original finale.
export const finale = 11
export const events: Event[] = [
  { title: 'Первая смена', kind: 'sprint', start: 0, length: 1465, target: 0, reward: 3800, area: 0 },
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
    start: 677,
    length: ring.length * 2,
    laps: 2,
    target: 0,
    reward: 6600,
    area: 1,
  },
  { title: 'Скольжение', kind: 'drift', start: 845, length: 1340, target: 780, reward: 5500, area: 1 },
  { title: 'На один вдох', kind: 'highway', start: 1084, length: 2020, target: 92, reward: 6800, area: 2 },
  {
    title: 'Глухая зона',
    kind: 'knockout',
    start: belt.nearest(ring.at(1214)).s,
    route: belt,
    length: belt.length,
    target: 0,
    reward: 7400,
    area: 2,
  },
  {
    title: 'Точка росы',
    kind: 'time',
    start: 0,
    length: ridge.length - 24,
    route: ridge,
    target: 88,
    reward: 6300,
    area: 2,
  },
  { title: 'Красный причал', kind: 'sprint', start: 1660, length: 2030, target: 0, reward: 8200, area: 3 },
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
    start: 0,
    length: glassRoute.length - 14,
    route: glassRoute,
    target: 19,
    reward: 5750,
    area: 1,
  },
  {
    title: 'Выше облаков',
    kind: 'time',
    start: 469,
    length: clouds.length - 493,
    route: clouds,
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
    closures: [
      { at: 289, lanes: [2] },
      { at: 521, lanes: [0, 1] },
    ],
    route: roads[14],
    target: 0,
    reward: 4650,
    area: 0,
  },
  {
    title: 'Огни Миража',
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
    start: 214,
    length: 2390,
    route: roads[15],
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
    closures: [
      { at: 315, lanes: [1, 2] },
      { at: 784, lanes: [0, 3], vehicle: 'sweeper' },
      { at: 1002, lanes: [1, 2] },
    ],
    route: roads[16],
    target: 0,
    reward: 7700,
    area: 2,
  },
  {
    title: 'Периметр Вектора',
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
    start: 0,
    length: approach.length - 22,
    route: approach,
    target: 23,
    reward: 8050,
    area: 2,
  },
  {
    title: 'Форсаж печей',
    kind: 'drag',
    start: 1260,
    length: 870,
    closures: [
      { at: 245, lanes: [2, 3] },
      { at: 512, lanes: [0, 1] },
      { at: 845, lanes: [2], vehicle: 'hauler' },
    ],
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
    start: 0,
    length: quarry.length - 24,
    route: quarry,
    target: 1650,
    reward: 9100,
    area: 3,
  },
  {
    title: 'Променад',
    kind: 'highway',
    start: 0,
    length: seafront.length - 24,
    route: seafront,
    target: 68,
    reward: 6350,
    area: 0,
  },
  {
    title: 'Гонка с маяком',
    kind: 'time',
    start: 0,
    length: beacon.length - 25,
    route: beacon,
    target: 156,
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
    kind: 'circuit',
    start: 830,
    length: perimeter.length,
    route: perimeter,
    target: 0,
    reward: 24500,
    area: 3,
  },
]
export const districts = [
  {
    name: 'Сити',
    rival: aliases[0],
    car: 1,
    bio: 'Диспетчер ночной доставки. Любит поздно тормозить.',
    message: 'Держись бирюзовых ворот. Выиграй два заезда в Сити, и я открою частоту Северной линии.',
  },
  {
    name: 'Северная линия',
    rival: aliases[1],
    car: 2,
    bio: 'Механик подземки. Проходит дуги в заносе.',
    message: 'Кто-то глушит наш канал. Забери два сигнала на линии, пока передатчик ещё слышно.',
  },
  {
    name: 'Сосновый кряж',
    rival: aliases[2],
    car: 5,
    bio: 'Бывшая раллистка. Входит в поворот по внешней.',
    message: 'Сигнал идёт от доков. На кряже туман, заходи шире. Две победы дадут код от портовой сети.',
  },
  {
    name: 'Порт Оникс',
    rival: aliases[3],
    car: 6,
    bio: 'Основатель лиги. Атакует на выходе из поворота.',
    message:
      'Город заговорит снова, если выиграешь два заезда у порта. Потом мы с тобой. Два круга без остановки.',
  },
]
export function goal(e: Event) {
  switch (e.kind) {
    case 'drag':
      return (
        'Стартуй и повышай передачу в зелёной зоне. Коротким нажатием влево или вправо уходи от ' +
        (e.closures?.some((q) => q.vehicle) ? 'барьеров и встречных машин.' : 'барьеров.')
      )
    case 'drift':
      return (
        'Набери ' +
        e.target +
        ' очков в заносах и финишируй. Коротко зажми ручник в повороте. Связывай заносы за 2,5 с, чтобы увеличить множитель до ×3.'
      )
    case 'checkpoint':
      return 'На старте ' + e.target + ' с. Каждые ворота дают ещё 3,35 с. Успей до нуля.'
    case 'trap':
      return 'Средняя скорость на воротах должна быть не ниже ' + e.target + ' км/ч.'
    case 'time':
      return 'Пройди все ворота за ' + e.target + ' с.'
    case 'knockout':
      return 'Каждые ' + eliminationSeconds + ' с выбывает последний. Продержись до конца и финишируй.'
    case 'circuit':
      return e.laps === 2
        ? 'Обойди трёх соперников за два круга по Лиоре.'
        : 'Заверши полный круг впереди трёх соперников.'
    case 'duel':
      return 'Обойди Вегу за два круга. Победа вернёт эфир Лиоре.'
    case 'highway':
      return 'Финишируй первым со средней скоростью от ' + e.target + ' км/ч за всю дистанцию.'
    default:
      return 'Пройди все ворота и финишируй первым.'
  }
}
export class Drift {
  distance = 0
  chain = 0
  best = 0
  remaining = 0
  get multiplier() {
    return 1 + Math.min(8, Math.floor(this.distance / 8)) * 0.25
  }
  end() {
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
    const slip = Math.abs(car.lateral)
    if (car.impact > 0.015 || forward <= 6 || slip <= 2.3 || metres <= 0) return 0
    // Count only the new part of the road actually driven this step.
    const travelled = Math.min(forward * dt, metres)
    const gain = slip * travelled * 2 * this.multiplier
    this.chain += gain
    this.best = Math.max(this.best, this.chain)
    this.distance += travelled
    this.remaining = 2.5
    return gain
  }
}
export const gateRadius = 9.53
export interface CourseGate extends Pose {
  at: number
  ri: number
  halfWidth: number
}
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
  finishFraction = 1
  done = false
  failed = false
  limit: number
  gates: number[]
  last = 0
  stall = 0
  position = 1
  constructor(public event: Event) {
    if (event.kind === 'drift') this.drift = new Drift()
    if (event.kind === 'drag') this.drag = new Drag(event)
    const laps = event.laps ?? 1
    const n = laps * Math.ceil(event.length / (82 * laps))
    this.gates = Array.from({ length: n }, (_, i) => (event.length * (i + 1)) / n)
    this.limit = event.target
  }
  get next() {
    return this.gates[this.gate] ?? this.event.length
  }
  get route() {
    return this.event.route ?? ring
  }
  // Narrow cut-throughs and full-width boulevards share one gate model.
  // The renderer and the timing line both use the clear width at this gate.
  checkpoint(at = this.next) {
    if (this.marker?.at !== at) {
      const p = this.route.at(this.event.start + at)
      const { ri } = closest(p)
      this.marker = { ...p, at, ri, halfWidth: Math.min(gateRadius, roads[ri].halfWidth - 0.48) }
    }
    return this.marker
  }
  get respawn() {
    return this.route.at(this.event.start + Math.max(0, this.last - 3), this.drag ? strip[this.drag.lane] : 0)
  }
  recover() {
    if (this.done) return
    this.drift?.end()
    this.drag?.recover(Math.max(0, this.last - 3), this.time)
    this.previousX = undefined
    this.progress = Math.max(0, this.last - 3)
    this.stall = 0
    this.contact = false
    this.resets++
  }
  // Test the swept centre of the car
  // against the line, including lateral motion while the car is sliding.
  private crossing(car: Car) {
    const gate = this.checkpoint()
    const sin = Math.sin(gate.yaw),
      cos = Math.cos(gate.yaw)
    const x = car.x - gate.x,
      z = car.z - gate.z
    const ahead = x * sin + z * cos
    if (ahead < -1e-7 || car.speed <= 0) return false
    const dx = this.previousX === undefined ? 0 : car.x - this.previousX
    const dz = this.previousX === undefined ? 0 : car.z - this.previousZ
    const travel = dx * sin + dz * cos
    if (this.previousX !== undefined && (travel <= 0 || ahead - travel > 1e-7)) return false
    const beyond = travel > 0 ? clamp(ahead / travel) : 0
    const side = (x - beyond * dx) * cos - (z - beyond * dz) * sin
    if (Math.abs(side) > gate.halfWidth) return false
    if (this.gate + 1 === this.gates.length) this.finishFraction = 1 - beyond
    return true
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
    this.peak = Math.max(this.peak, Math.abs(car.speed) * 3.6)
    if (car.impact > 0.15 && !this.contact) this.hits++
    this.contact = car.impact > 0.015
    const nearest = this.route.nearest(car)
    const local = !this.route.loop
      ? nearest.s - e.start
      : this.last +
        mod(nearest.s - e.start - this.last + this.route.length / 2, this.route.length) -
        this.route.length / 2
    if (this.drag) {
      this.drag.check(local, nearest.lane, this.time)
      if (this.drag.failure) {
        this.failed = this.done = true
        return
      }
    }
    const forward = Math.cos(car.yaw - this.route.at(nearest.s).yaw) * car.speed
    if (nearest.d < width + 1) {
      const crossed = Math.abs(local - this.next) < 6 && forward > 0 && this.crossing(car)
      this.progress = crossed ? this.next : clamp(local, this.last - 20, this.next - 0.001)
      // No points for oscillating or repeatedly driving the same stretch after a reset.
      if (this.drift) this.score += this.drift.tick(car, dt, this.progress - this.farthest, forward)
      this.farthest = Math.max(this.farthest, this.progress)
      if (crossed) {
        this.last = this.next
        this.gate++
        this.splits.push(this.time)
        if (
          (e.kind === 'circuit' || e.kind === 'duel') &&
          this.gate % (this.gates.length / (e.laps ?? 1)) === 0
        ) {
          this.laps.push(this.time - this.lastLap)
          this.lastLap = this.time
        }
        if (e.kind === 'trap') {
          this.traps.push(car.speed * 3.6)
          // Recompute from the samples so an incremental mean cannot turn
          // an exact target into 72.99999999999999 km/h.
          const total = this.traps.reduce((sum, speed) => sum + speed, 0)
          this.score = Math.round((total / this.gate) * 1e9) / 1e9
        }
        if (e.kind === 'checkpoint' && this.gate < this.gates.length)
          this.limit = Math.round((this.limit + 3.35) * 100) / 100
        if (this.gate >= this.gates.length) {
          this.done = true
          this.finishSpeed = Math.max(0, car.speed * 3.6)
        }
      }
    } else this.drift?.end()
    if (this.done && e.kind === 'highway' && (e.length / this.time) * 3.6 < e.target) this.failed = true
    if (this.done && ['trap', 'drift'].includes(e.kind) && this.score < e.target) this.failed = true
    this.previousX = car.x
    this.previousZ = car.z
    this.stall = forward < 2 || local > this.next + 6 ? this.stall + dt : 0
  }
}
// Validate gates first. Same-tick finishes are decided by the intersection
// along that step, independently of which seat was simulated first.
export function standings(a: Run, b: Run) {
  if (a.failed !== b.failed) return a.failed ? 1 : -1
  if (a.failed && a.event.kind === 'knockout') return b.time - a.time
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
  const bend = angle(run.route.at(s + 35).yaw - run.route.at(s + 5).yaw)
  const corner = Math.abs(angle(run.route.at(s + 29).yaw - run.route.at(s - 7).yaw))
  const lane = ([-4.8, 4.6, -1.8, 1][index] ?? 0) + clamp(bend * 3, -1, 1) * (driver?.apex ?? 0) * 2.2
  pace *= driver?.pace ?? 1
  // Tight joins need a lower entry speed and room to unwind the wheel.
  const tighten = run.event.route ? clamp((corner - 0.45) / 0.62) : 0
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
        ((run.event.route ? 4.9 : 6.8) * car.spec.grip) / Math.max(0.001, curve) +
          i * 13 * (run.event.route ? 9 : 12) * (driver?.brake ?? 1),
      ) * Math.min(1, pace),
    )
  }
  if (run.event.route)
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
