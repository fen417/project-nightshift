import { CityContactWorld } from './vehicle/contactWorld'
import { Car, idle, step } from './physics'
import { stock } from './catalog'
import { events, Run } from './race'
import { Rival } from './rivals'
import { ring } from './roads'

let attempted = false

// The first cold WASM/controller batch costs noticeably more than the next
// ones. Spend that work once during the loading barrier, not on green.
// Tiny isolated world, no city mesh, no real seats, no random seed or clock.
export function warmAuthorityPhysics() {
  if (attempted) return false
  attempted = true
  let world: CityContactWorld | undefined
  try {
    const w = (world = new CityContactWorld({ x: 0, y: -9.81, z: 0 }))
    w.timestep = step
    const cars = [
      new Car(w, stock(7), ring.at(100, -2.63)),
      new Car(w, stock(8), ring.at(100, 2.63)),
      new Car(w, stock(9), ring.at(94, -2.63)),
    ]
    const runs = cars.map(() => new Run(events[0], false, true))
    const rivals = [new Rival(cars[1], runs[1], 0, 'network'), new Rival(cars[2], runs[2], 1, 'network')]
    for (let i = 0; i < 4; i++) {
      cars.forEach((c, j) => c.before(j ? rivals[j - 1].drive(cars, 0.25) : { ...idle, gas: 0.6 }, 0.25))
      w.step()
      cars.forEach((c, j) => {
        c.after()
        runs[j].tick(c, step)
      })
    }
    return true
  } catch {
    // Optional prewarm can never strand the real race or its loaded ack.
    return false
  } finally {
    try {
      world?.free()
    } catch {
      /* no real world was allocated here */
    }
  }
}
