import type { Batch, Point } from './geometry'

// The corner lamps share the proxy's bumper wrap in trafficShell. The far
// version also goes into parkedCar, which reads only unindexed quads in
// material classes 0–4. No additional meshes or per-car textures.
export function vertoLamps(body: Batch, side: number, nose: number, rear: number, far: boolean) {
  const signal = side < 0 ? 6 : 7
  const front = (x: number, h: number, d = 0.021): Point => [side * x, h, nose + d]
  const tail = (x: number, h: number, d = 0.019): Point => [side * x, h, rear - d]
  const red = 0xff0919,
    chrome = 0xa3aebe,
    white = 0xb4eaff
  // Rising outer point follows the bonnet onto the wing. Keep the two
  // bulbs below that bend, with the indicator in the rearward tip.
  const lens = far ? white : 0x475467
  body.quad(
    front(0.462, 0.624),
    front(0.656, 0.548),
    front(0.656, 0.685),
    front(0.514, 0.684),
    lens,
    far ? 3 : 8,
  )
  body.quad(
    front(0.656, 0.548),
    front(0.788, 0.567),
    front(0.82, 0.686),
    front(0.656, 0.685),
    lens,
    far ? 3 : 8,
  )
  body.quad(
    front(0.514, 0.684),
    front(0.82, 0.686),
    front(0.835, 0.779, -0.262),
    front(0.708, 0.741, -0.113),
    far ? white : chrome,
    far ? 3 : 8,
  )
  // The clear cap turns onto the side above the round red chamber.
  body.quad(
    tail(0.629, 0.623),
    tail(0.835, 0.645),
    tail(0.839, 0.921),
    tail(0.614, 0.903),
    far ? red : 0x691621,
    far ? 4 : 0,
  )
  body.quad(
    tail(0.835, 0.645),
    tail(0.924, 0.679, -0.167),
    tail(0.895, 0.976, -0.211),
    tail(0.839, 0.921),
    0x7b1722,
    far ? 4 : 0,
  )
  body.quad(
    tail(0.614, 0.903),
    tail(0.839, 0.921),
    tail(0.828, 1.018),
    tail(0.679, 0.992),
    chrome,
    far ? 2 : 8,
  )
  body.quad(
    tail(0.839, 0.921),
    tail(0.895, 0.976, -0.211),
    tail(0.855, 1.056, -0.184),
    tail(0.828, 1.018),
    chrome,
    far ? 2 : 8,
  )
  // Even the parked shell keeps the contrasting registration recess
  // and the two grille apertures. Split them at the vehicle centre so
  // both halves receive the same bumper curvature as the underlying ribs.
  const black = 0x111823
  body.quad(front(0, 0.236), front(0.398, 0.246), front(0.457, 0.365), front(0, 0.365), black)
  body.quad(
    front(0, 0.37, 0.042),
    front(0.237, 0.37, 0.042),
    front(0.237, 0.49, 0.042),
    front(0, 0.49, 0.042),
    black,
  )
  if (far) {
    body.quad(front(0, 0.556), front(0.38, 0.56), front(0.438, 0.676), front(0, 0.677), black)
    body.quad(tail(0, 0.621), tail(0.264, 0.621), tail(0.264, 0.752), tail(0, 0.752), black)
    return
  }
  for (const y of [0.261, 0.291, 0.321, 0.351]) {
    const w = 0.404 + (y - 0.262) * 0.448
    body.quad(
      front(0, y, 0.027),
      front(w, y, 0.027),
      front(w, y + 0.009, 0.027),
      front(0, y + 0.009, 0.027),
      0x414b57,
    )
  }
  body.quad(
    front(0, 0.586, 0.059),
    front(0.422, 0.609, 0.045),
    front(0.422, 0.632, 0.045),
    front(0, 0.615, 0.059),
    chrome,
    8,
  )
  if (side === 1) {
    body.quad(
      front(-0.19, 0.441, 0.047),
      front(0.19, 0.441, 0.047),
      front(0.19, 0.454, 0.047),
      front(-0.19, 0.454, 0.047),
      chrome,
      8,
    )
    body.quad(
      tail(-0.29, 0.78, 0.025),
      tail(0.29, 0.78, 0.025),
      tail(0.29, 0.805, 0.025),
      tail(-0.29, 0.805, 0.025),
      chrome,
      8,
    )
  }
  function circle(
    at: typeof front,
    x: number,
    y: number,
    r: number,
    h: number,
    depth: number,
    color: number,
    tag: number,
    inner = 0,
  ) {
    const pt = (i: number, k: number) =>
      at(x + k * r * Math.cos((i * Math.PI) / 6), y + k * h * Math.sin((i * Math.PI) / 6), depth)
    const step = inner ? 1 : 2
    for (let i = 0; i < 12; i += step) {
      body.quad(pt(i, 1), pt(i + 1, 1), inner ? pt(i + 1, inner) : pt(i + 2, 1), pt(i, inner), color, tag)
    }
  }
  for (const [x, y, r] of [
    [0.537, 0.637, 0.055],
    [0.692, 0.651, 0.082],
  ]) {
    circle(front, x, y, r, r * 0.92, 0.039, chrome, 8, 0.61)
    circle(front, x, y, r * 0.62, r * 0.58, 0.04, 0xc9d6e1, 24)
    circle(front, x, y, r * 0.33, r * 0.32, 0.045, white, 3)
  }
  body.quad(
    front(0.73, 0.716, -0.027),
    front(0.813, 0.699, 0.015),
    front(0.851, 0.773, -0.142),
    front(0.817, 0.769, -0.145),
    0xff8811,
    signal,
  )
  circle(tail, 0.731, 0.817, 0.091, 0.085, 0.036, red, 4)
  circle(tail, 0.728, 0.681, 0.069, 0.032, 0.036, 0xeaffff, 5)
  circle(tail, 0.769, 0.963, 0.047, 0.032, 0.036, 0xff8410, signal)
  body.quad(front(0.544, 0.25), front(0.819, 0.245), front(0.824, 0.358), front(0.561, 0.343), 0x0b1119, 0)
  circle(front, 0.75, 0.303, 0.049, 0.045, 0.039, chrome, 8, 0.73)
  circle(front, 0.75, 0.303, 0.037, 0.034, 0.04, white, 3)
}
