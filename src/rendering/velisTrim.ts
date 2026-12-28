import type { Batch, Point } from './geometry'

// Keep the hooked daytime strip and the four round lamps on cars that
// never load the garage model. Everything shares the traffic body batch.
export function velisTrim(body: Batch, s: number, nose: number, rear: number, far: boolean) {
  const dark = 0x0d111a, metal = 0xa7988d, white = 0xc6edff
  const face = (x: number, y: number, d: number): Point => [s * x, y, nose + d]
  const foot = (x: number, y: number): Point => [s * x, y, rear - 0.012]
  body.quad(foot(0.39, 0.65), foot(0.85, 0.632), foot(0.85, 0.859), foot(0.423, 0.846), dark)
  const count = far ? 7 : 14
  for (const [x, y, r] of [[0.503, 0.751, 0.067], [0.711, 0.756, 0.084]]) {
    const p = (i: number, k: number): Point => {
      const a = i * 2 * Math.PI / count
      return [s * (x + r * k * Math.cos(a)), y + r * k * Math.sin(a), rear - 0.025]
    }
    for (let i = 0; i < count; i++)
      body.quad(p(i, 1), p(i + 1, 1), p(i + 1, 0.66), p(i, 0.66), 0xff1127, 4)
  }
  body.quad(face(0.325, 0.495, 0.012), face(0.723, 0.483, 0.012),
    face(0.852, 0.619, 0.012), face(0.54, 0.577, 0.012), dark)
  body.quad(face(0.369, 0.498, 0.019), face(0.712, 0.51, 0.019),
    face(0.712, 0.534, 0.019), face(0.375, 0.509, 0.019), white, 3)
  body.quad(face(0.712, 0.51, 0.019), face(0.798, 0.594, 0.019),
    face(0.785, 0.6, 0.019), face(0.712, 0.534, 0.019), white, 3)
  body.quad(face(0, 0.202, 0.024), face(0.528, 0.22, 0.024),
    face(0.496, 0.459, 0.024), face(0, 0.484, 0.024), dark)
  if (far) return
  const signal = s < 0 ? 6 : 7
  for (const [x, width, c, k] of [[0.527, 0.106, 0xc5d9e2, 5], [0.687, 0.172, 0xff820e, signal]])
    body.box([s * x, 0.643, rear - 0.024], width, 0.019, 0.008, c, k)
  for (const [x, y] of [[0.587, 0.552], [0.704, 0.57]])
    body.box(face(x, y, 0.023), 0.038, 0.036, 0.009, white, 3)
  body.box(face(0.785, 0.594, 0.026), 0.058, 0.013, 0.009, 0xff820e, signal)
  for (let i = 0; i < 4; i++) {
    const y = 0.254 + 0.058 * i
    body.quad(face(0, y, 0.03), face(0.502, y, 0.03), face(0.502, y + 0.009, 0.03), face(0, y + 0.009, 0.03), metal, 8)
  }
  body.quad(face(0.579, 0.206, 0.026), face(0.781, 0.188, 0.026),
    face(0.754, 0.44, 0.026), face(0.68, 0.409, 0.026), dark)
  for (const [z, y] of [[rear - 0.022, 0.764], [nose + 0.027, 0.558]])
    body.quad([0, y - 0.023, z], [s * 0.154, y + 0.022, z], [s * 0.057, y + 0.02, z], [0, y - 0.004, z], metal, 8)
  body.quad([s * 0.941, 0.571, 0.553], [s * 0.965, 0.572, 0.938],
    [s * 0.963, 0.765, 0.883], [s * 0.941, 0.78, 0.553], dark)
  for (const y of [0.639, 0.705])
    body.beam([s * 0.945, y, 0.569], [s * 0.969, y - 0.009, 0.902], 0.007, metal, 8)
  if (s > 0) {
    body.box([0, 1.321, -0.639], 0.293, 0.059, 0.102, dark)
    body.box([0, 1.324, -0.696], 0.251, 0.019, 0.013, 0xff1127, 4)
  }
}
