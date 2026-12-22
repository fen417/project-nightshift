import { styles, aliases } from './challenges'
import type { Car, Input } from './physics'
import { angle, clamp, mod, ring, width, roads, Road } from './roads'
export const kinds = {
  sprint: 'Спринт',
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
  route?: Road
}
function route(...segments: [number, number, number][]) {
  const path: [number, number][] = []
  const corners: number[] = []
  for (const [id, from, to] of segments) {
    const n = Math.ceil(Math.abs(to - from) / 22)
    if (path.length) corners.push(path.length - 1)
    for (let i = 0; i <= n; i++) {
      if (i === 0 && path.length) continue
      const p = roads[id].at(from + ((to - from) * i) / n)
      path.push([p.x, p.z])
    }
  }
  for (const j of corners) {
    const [a, b, c] = path.slice(j - 1, j + 2)
    path[j] = [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4]
  }
  return new Road(path, false, 10)
}
const meridian = route([0, 147, ring.knots[4]], [2, 0, roads[2].length])
const transit = route([0, 581, ring.knots[10]], [1, roads[1].length, 0])
const ridge = route([0, 1380, ring.knots[15]], [2, roads[2].length, 0], [0, ring.knots[4], 668])
const glassRoute = route([13, 184, 0], [2, 0, 489])
// These ids are also used by profile records, bonus goals, radio messages
// and multiplayer invitations. Append new starts after the original finale.
export const finale = 11
export const events: Event[] = [
  { title: 'Первая смена', kind: 'sprint', start: 0, length: 770, target: 0, reward: 3800, area: 0 },
  {
    title: 'Нулевой меридиан',
    kind: 'time',
    start: 0,
    length: meridian.length - 22,
    route: meridian,
    target: 56,
    reward: 3900,
    area: 0,
  },
  { title: 'Пульс города', kind: 'trap', start: 14, length: 664, target: 73, reward: 4200, area: 0 },
  {
    title: 'Пятый тоннель',
    kind: 'checkpoint',
    start: 0,
    length: transit.length - 22,
    route: transit,
    target: 17,
    reward: 4700,
    area: 1,
  },
  { title: 'Вне эфира', kind: 'circuit', start: 677, length: ring.length, target: 0, reward: 6600, area: 1 },
  { title: 'Скольжение', kind: 'drift', start: 845, length: 679, target: 380, reward: 5500, area: 1 },
  { title: 'На один вдох', kind: 'highway', start: 1084, length: 1340, target: 92, reward: 6800, area: 2 },
  {
    title: 'Глухая зона',
    kind: 'knockout',
    start: 1214,
    length: ring.length,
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
    target: 58,
    reward: 6300,
    area: 2,
  },
  { title: 'Красный причал', kind: 'sprint', start: 1660, length: 1240, target: 0, reward: 8200, area: 3 },
  { title: 'Последний паром', kind: 'trap', start: 1810, length: 1000, target: 96, reward: 7600, area: 3 },
  {
    title: 'До рассвета',
    kind: 'duel',
    start: 2010,
    length: ring.length * 2,
    target: 0,
    reward: 15800,
    area: 3,
  },
  {
    title: 'Береговой огонь',
    kind: 'sprint',
    start: 412,
    length: 1040,
    route: roads[10],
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
    target: 14,
    reward: 5750,
    area: 1,
  },
  {
    title: 'Выше облаков',
    kind: 'time',
    start: 469,
    length: roads[3].length - 493,
    route: roads[3],
    target: 49,
    reward: 7200,
    area: 2,
  },
  {
    title: 'Медная дуга',
    kind: 'trap',
    start: 78,
    length: roads[12].length - 95,
    route: roads[12],
    target: 84,
    reward: 7950,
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
    case 'drift':
      return (
        'Набери ' + e.target + ' очков в заносах и финишируй. На скорости коротко зажми ручник в повороте.'
      )
    case 'checkpoint':
      return 'На старте ' + e.target + ' с. Каждые ворота дают ещё 3,35 с. Успей до нуля.'
    case 'trap':
      return 'Средняя скорость на воротах должна быть не ниже ' + e.target + ' км/ч.'
    case 'time':
      return 'Пройди все ворота за ' + e.target + ' с.'
    case 'knockout':
      return 'Каждые 21 с выбывает последний. Продержись до конца и финишируй.'
    case 'circuit':
      return 'Обойди трёх соперников за полный круг по Лиоре.'
    case 'duel':
      return 'Обойди Вегу за два круга. Победа вернёт эфир Лиоре.'
    case 'highway':
      return 'Финишируй первым со средней скоростью от ' + e.target + ' км/ч за всю дистанцию.'
    default:
      return 'Пройди все ворота и финишируй первым.'
  }
}
export class Run {
  time = 0
  gate = 0
  progress = 0
  score = 0
  peak = 0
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
    const laps = event.kind === 'duel' ? 2 : 1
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
  get respawn() {
    return this.route.at(this.event.start + Math.max(0, this.last - 3))
  }
  recover() {
    if (this.done) return
    this.previousX = undefined
    this.progress = Math.max(0, this.last - 3)
    this.stall = 0
    this.contact = false
    this.resets++
  }
  // The mesh has uprights at ±9.53 m. Test the swept centre of the car
  // against the line, including lateral motion while the car is sliding.
  private crossing(car: Car) {
    const gate = this.route.at(this.event.start + this.next)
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
    if (Math.abs(side) > 9.53) return false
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
    const forward = Math.cos(car.yaw - this.route.at(nearest.s).yaw) * car.speed
    if (nearest.d < width + 1) {
      const crossed = Math.abs(local - this.next) < 6 && forward > 0 && this.crossing(car)
      this.progress = crossed ? this.next : clamp(local, this.last - 20, this.next - 0.001)
      // No points for oscillating or repeatedly driving the same stretch after a reset.
      if (e.kind === 'drift' && forward > 6 && Math.abs(car.lateral) > 2.3 && this.progress > this.farthest)
        this.score += Math.abs(car.lateral) * Math.min(forward * dt, this.progress - this.farthest) * 2
      this.farthest = Math.max(this.farthest, this.progress)
      if (crossed) {
        this.last = this.next
        this.gate++
        this.splits.push(this.time)
        if (
          (e.kind === 'circuit' && this.gate === this.gates.length) ||
          (e.kind === 'duel' && this.gate % (this.gates.length / 2) === 0)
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
        if (this.gate >= this.gates.length) this.done = true
      }
    }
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
  const road = run.route.nearest(car),
    s = road.s,
    v = Math.abs(car.speed)
  const bend = angle(run.route.at(s + 35).yaw - run.route.at(s + 5).yaw)
  const lane = ([-4.8, 4.6, -1.8, 1][index] ?? 0) + clamp(bend * 3, -1, 1) * (driver?.apex ?? 0) * 2.2
  pace *= driver?.pace ?? 1
  const aim = run.route.at(s + clamp(6 + v * 0.42, 7, 25), lane)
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
