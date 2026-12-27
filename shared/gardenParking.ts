import { roads } from './roads'

// The row follows a bend, so its end walls and parking spaces are not
// parallel. Share the exact trapezoids between the ground and the city rim.
const road = roads[5]
const first = 581,
  step = 5.2
const models = [7, 0, 2, 8, 3, 1, 9, 0, 5, 6, 4]
const section = (i: number) => {
  const station = first + i * step
  return { station, entry: road.at(station, -12), back: road.at(station, -32) }
}
const edges = Array.from({ length: models.length + 1 }, (_, i) => section(i))
export const parkingContour = [...edges.map((e) => e.entry), ...edges.map((e) => e.back).reverse()]
export const parkingBays = models.map((model, i) => {
  const p = road.at(first + (i + 0.5) * step, -21)
  p.yaw += i % 3 === 2 ? Math.PI / 2 : -Math.PI / 2
  return { p, model, occupied: i % 4 !== 1, a: edges[i], b: edges[i + 1] }
})
const x0 = Math.min(...parkingContour.map((p) => p.x)),
  x1 = Math.max(...parkingContour.map((p) => p.x))
const z0 = Math.min(...parkingContour.map((p) => p.z)),
  z1 = Math.max(...parkingContour.map((p) => p.z))
export function onGardenParking(x: number, z: number) {
  if (x < x0 || x > x1 || z < z0 || z > z1) return false
  let inside = false
  let a = parkingContour[parkingContour.length - 1]
  for (const b of parkingContour) {
    if (a.z > z !== b.z > z && x < a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z)) inside = !inside
    a = b
  }
  return inside
}
