import { gridLane, strip } from './drag'
import { Car, idle, step, worldForCity, type Assist, type Input } from './physics'
import { ring, locate, type Pose } from './roads'
import { styles } from './challenges'
import { stock, plateText, type Build } from './catalog'
import { eliminationSeconds, Run, events, districts, autopilot, standings, type Event } from './race'
import { colors, type Driver } from './network'
import { Traffic } from './traffic'
import { Weather } from './weather'
import type { Pursuit } from './police/pursuit'
export class Session {
  pursuit?: Pursuit
  world = worldForCity()
  traffic?: Traffic
  cars: Car[] = []
  runs: Run[] = []
  weather: Weather
  weatherStart = 0
  distance = 0
  peak = 0
  time = 0
  countdown = 0
  eliminated = 0
  lastElimination = 0
  get player() {
    return this.cars[0]
  }
  get run(): Run | undefined {
    return this.runs[0]
  }
  constructor(
    build: Build,
    mode: Assist,
    weather: number,
    public event?: Event,
    free = false,
    spawn?: Pose,
  ) {
    this.weather = new Weather(weather)
    const start = event?.start ?? 0
    const drag = event?.kind === 'drag'
    this.cars.push(
      new Car(
        this.world,
        build,
        spawn ?? (event?.route ?? ring).at(start, drag ? strip[gridLane[0]] : 0),
        mode,
      ),
    )
    if (free) {
      this.traffic = new Traffic(this.world, this.player)
      this.cars.push(...this.traffic.drivers.map((a) => a.c))
    }
    if (!event) return
    this.countdown = 3
    this.runs.push(new Run(event))
    const rivals =
      event.kind === 'duel'
        ? 1
        : ['drag', 'sprint', 'circuit', 'knockout', 'highway'].includes(event.kind)
          ? 3
          : 0
    for (let i = 0; i < rivals; i++) {
      const b = stock(
        drag && (i === 0 || this.player.spec.hp < 205)
          ? build.id
          : i === 0
            ? districts[event.area].car
            : i === 1
              ? event.area
              : Math.min(5, event.area + 1),
      )
      b.paint = ['#ff831d', '#257aff', '#ee2452'][i]
      b.wing = i === 1 ? 2 : i === 2 ? 0 : 1
      this.cars.push(
        new Car(
          this.world,
          b,
          (event.route ?? ring).at(
            drag ? start : start + 6 + i * 5,
            drag ? strip[gridLane[i + 1]] : [-4.8, 4.6, -2.2][i],
          ),
        ),
      )
      this.runs.push(new Run(event))
    }
    this.runs.forEach((r, i) => {
      if (r.drag) r.drag.lane = gridLane[i]
      r.position = this.runs.length - i
    })
  }
  static grid(id: number, drivers: Driver[]) {
    const event = events[id]
    const s = new Session(stock(drivers[0].model), 'Balanced', 2)
    s.event = event
    s.countdown = 4
    drivers.forEach((d, i) => {
      const route = event.route ?? ring
      const front = route.loop ? event.start : Math.max(event.start, 6 * Math.floor((drivers.length - 1) / 2))
      const p = route.at(front - 6 * Math.floor(i / 2), i % 2 ? 2.63 : -2.63)
      const b = stock(d.model)
      b.paint = colors[i]
      b.plate = plateText(d.plate)
      if (!i) {
        s.player.reset(p)
        s.player.build.paint = b.paint
        s.player.build.plate = b.plate
      } else s.cars.push(new Car(s.world, b, p))
      const r = new Run(event)
      r.position = i + 1
      s.runs.push(r)
    })
    return s
  }
  reset(i = 0) {
    const c = this.cars[i]
    const run = this.runs[i]
    if (run?.done || this.countdown > 0) return
    c.reset(run?.respawn ?? locate(c))
    run?.recover()
  }
  private measure() {
    const c = this.player
    this.distance += Math.hypot(c.speed, c.lateral) * step
    this.peak = Math.max(this.peak, Math.abs(c.speed) * 3.6)
  }
  tick(input: Input, network?: Input[]) {
    if (!network && this.run?.done) return
    if (this.countdown > 0) {
      if (this.run?.drag)
        for (const [i, r] of this.runs.entries()) {
          const car = this.cars[i]
          r.drag!.lights = 3 - Math.ceil(this.countdown)
          r.drag!.stage(car, i === 0 ? input.gas : car.rpm < 3550 + i * 605 ? 1 : 0, step)
        }
      this.countdown = Math.max(0, Math.round(this.countdown / step) - 1) * step
      return
    }
    this.time = (Math.round(this.time / step) + 1) * step
    this.weather.update(this.weatherStart + this.time, step)
    if (this.traffic) {
      this.pursuit?.before(this.weather.wet)
      this.traffic.tick(this.time, step, this.player)
      this.player.before(input, this.weather.wet)
      this.world.step()
      this.player.after()
      this.pursuit?.after(this.time)
      this.measure()
      return
    }
    this.cars.forEach((car, i) => {
      if (!car.body.isEnabled()) return
      const run = this.runs[i]
      if (!network && i && run.stall > 3 && !run.done) this.reset(i)
      const control = network
        ? network[i]
        : i === 0
          ? input
          : run.done
            ? idle
            : run.drag
              ? run.drag.drive(
                  car,
                  run.progress,
                  this.time,
                  i - 1,
                  Math.min(
                    0.98,
                    (0.73 + 0.055 * run.event.area + (i === 1 ? 0.045 : 0)) *
                      Math.min(1, this.player.spec.hp / car.spec.hp),
                  ),
                  (lane) =>
                    this.runs.some(
                      (other, j) =>
                        j !== i &&
                        !other.done &&
                        other.drag?.lane === lane &&
                        Math.abs(other.progress - run.progress) < 12,
                    ),
                )
              : autopilot(
                  car,
                  run,
                  i - 1,
                  run.event.kind === 'duel' ? 0.98 : [0.67, 0.69, 0.71][i - 1] + 0.057 * run.event.area,
                  i === 1 ? styles[run.event.area] : undefined,
                )
      car.before(run?.drag && !run.done ? run.drag.control(car, control, step) : control, this.weather.wet)
    })
    this.world.step()
    this.cars.forEach((c, i) => {
      if (!c.body.isEnabled()) return
      c.after()
      this.runs[i]?.tick(c, step)
      if (i && this.runs[i]?.drag?.failure) c.body.setEnabled(false)
    })
    this.measure()
    if (!this.run) return
    const order = [...this.runs].sort(standings)
    order.forEach((r, i) => (r.position = i + 1))
    if (
      this.run.event.kind === 'knockout' &&
      this.eliminated < order.length - 1 &&
      this.time - this.lastElimination >= eliminationSeconds
    ) {
      const last = order[order.length - 1 - this.eliminated]
      if (last.done) return
      this.eliminated++
      this.lastElimination = this.time
      last.failed = last.done = true
      const out = this.runs.indexOf(last)
      if (out > 0) this.cars[out].body.setEnabled(false)
    }
  }
  dispose() {
    this.world.free()
  }
}
