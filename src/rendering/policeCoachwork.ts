import type { Unit } from '../../shared/police/unit'
import profiles from '../../shared/bodyProfiles.json'
import { Batch, RGB, plus, type Point } from './geometry'
import { equipment } from './policeAppearance'

const rubber = 0x131924,
  satin = 0x536171,
  dark = 0x242e3c,
  machined = 0x9faeb8,
  trim = 0x101825

// Bevelled instrument housings, not stacks of unrelieved rectangular cubes.
// All pieces go into the existing metal / two emissive / two halo batches.
function chamfer(b: Batch, p: Point, w: number, h: number, d: number, c: number, cut = 0.024, mode = 0) {
  const v = Math.min(cut, w * 0.22, d * 0.22, h * 0.38)
  const ring = (y: number, shrink: number): Point[] => {
    const x = w * 0.5 - shrink,
      z = d * 0.5 - shrink,
      r = Math.min(v, x * 0.48, z * 0.48)
    return [
      [-x + r, y, -z],
      [x - r, y, -z],
      [x, y, -z + r],
      [x, y, z - r],
      [x - r, y, z],
      [-x + r, y, z],
      [-x, y, z - r],
      [-x, y, -z + r],
    ].map((q) => plus(p, q as Point))
  }
  const rows = [ring(-h * 0.5, v), ring(-h * 0.5 + v, 0), ring(h * 0.5 - v, 0), ring(h * 0.5, v)]
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < 8; i++) {
      const n = (i + 1) % 8
      b.quad(rows[j][i], rows[j][n], rows[j + 1][n], rows[j + 1][i], c, mode)
    }
  for (const row of [rows[0], rows[3]]) {
    b.quad(row[0], row[1], row[4], row[5], c, mode)
    b.quad(row[1], row[2], row[3], row[4], c, mode)
    b.quad(row[5], row[6], row[7], row[0], c, mode)
  }
}
// Octagonal tubing with continuous cross section: bars and antennae need real
// silhouettes, not a flat board across a headlamp. Existing collision hull unchanged.
function tube(b: Batch, a: Point, z: Point, r: number, c: number) {
  const d = z.map((v, i) => v - a[i]) as Point,
    len = Math.hypot(...d) || 1
  const n = d.map((v) => v / len) as Point
  const p: Point = Math.abs(n[1]) > 0.94 ? [1, 0, 0] : [n[2], 0, -n[0]]
  const m = Math.hypot(...p) || 1
  const x = p.map((v) => v / m) as Point
  const y: Point = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]]
  const at = (q: Point, i: number): Point => {
    const a = (i * Math.PI) / 4
    return q.map((v, j) => v + r * (x[j] * Math.cos(a) + y[j] * Math.sin(a))) as Point
  }
  for (let i = 0; i < 8; i++) b.quad(at(a, i), at(z, i), at(z, i + 1), at(a, i + 1), c)
}
// Flush lens faces: two triangles, not twelve hidden box faces per LED.
function faceZ(
  b: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  c: number,
  dir: number,
  k = 0,
) {
  const a: Point = [x - w * 0.5, y - h * 0.5, z],
    q: Point = [x + w * 0.5, y - h * 0.5, z],
    r: Point = [x + w * 0.5, y + h * 0.5, z],
    t: Point = [x - w * 0.5, y + h * 0.5, z]
  if (dir > 0) b.quad(a, q, r, t, c, k)
  else b.quad(q, a, t, r, c, k)
}
export function policeKit(unit: Unit) {
  const metal = new Batch(),
    red = new Batch(),
    blue = new Batch(),
    ruby = new Batch(),
    ice = new Batch()
  const p = profiles[unit.car.spec.shape],
    kit = equipment(unit.tier)
  // Normalised chassis coordinates, matching both the stock GLB and traffic shell.
  const z = (p.crown + p.sail) * 0.5,
    width = kit.width,
    depth = kit.depth
  const foot = p.height - 0.036,
    base = foot + 0.052,
    y = base + 0.017 + kit.height * 0.5
  // Roof feet, cable cover and swept low-profile crossbar, five distinct profiles.
  for (const s of [-1, 1]) {
    chamfer(metal, [s * width * 0.325, foot + 0.018, z], 0.132, 0.067, depth * 0.76, rubber, 0.019)
    chamfer(metal, [s * width * 0.325, base - 0.015, z], 0.099, 0.039, depth * 0.63, satin, 0.012)
  }
  chamfer(metal, [0, base + 0.006, z], width, 0.049, depth, trim, 0.032)
  chamfer(metal, [0, y + kit.height * 0.49, z], width * 0.97, 0.025, depth * 0.92, machined, 0.012)
  chamfer(metal, [0, y, z], 0.103, kit.height, depth * 0.91, dark, 0.014)
  for (const s of [-1, 1]) {
    const lit = s < 0 ? blue : red,
      flare = s < 0 ? ice : ruby
    const color = s < 0 ? 0x326dff : 0xff2342,
      lens = s < 0 ? 0x253a6e : 0x681d2b
    const span = width * 0.5 - 0.075,
      podW = (span - 0.03) / kit.pods
    // Dark translucent-looking lenses remain present when the siren is quiet.
    chamfer(metal, [s * (span * 0.5 + 0.058), y, z], span, kit.height, depth * 0.91, lens, 0.018)
    for (let i = 0; i < kit.pods; i++) {
      const x = s * (0.07 + podW * (i + 0.5))
      // black dividing fins, polished reflector and two independent optical faces
      for (const side of [-1, 1]) {
        const zz = z + side * depth * 0.474
        faceZ(metal, s * (0.07 + podW * i), y, zz, 0.009, kit.height * 0.91, rubber, side)
        faceZ(metal, x, y, zz + side * 0.003, podW * 0.69, kit.height * 0.55, lens, side)
        faceZ(lit, x, y, zz + side * 0.008, podW * 0.69, kit.height * 0.55, color, side, 2)
        faceZ(
          lit,
          x,
          y + 0.001,
          zz + side * 0.014,
          podW * 0.34,
          kit.height * 0.28,
          s < 0 ? 0xcee8ff : 0xffced2,
          side,
          2,
        )
      }
    }
    // The wrapped end emitter makes the bar readable broadside as well.
    const end = s * (width * 0.5 - 0.012)
    lit.box([end + s * 0.009, y, z], 0.009, kit.height * 0.57, depth * 0.41, color, 2)
    // Halo planes remain the two old batched glow objects; modest sized around the lens.
    const cx = s * width * 0.3,
      w = 0.94,
      h = 0.43
    for (const zz of [z - depth * 0.51, z + depth * 0.51])
      flare.quad([cx - w, y - h, zz], [cx + w, y - h, zz], [cx + w, y + h, zz], [cx - w, y + h, zz], color, 4)
    flare.quad(
      [cx, y - h, z - 0.75],
      [cx, y - h, z + 0.75],
      [cx, y + h, z + 0.75],
      [cx, y + h, z - 0.75],
      color,
      4,
    )

    // Flush grille / rear repeater modules sit in rubber surrounds. Dynamic LED
    // light and glazing are geometrically distinct, so the unlit car still looks equipped.
    const nz = p.front_end + 0.019,
      rz = -p.rear_end - 0.015,
      frontY = p.nose - 0.135,
      rearY = p.boot - 0.2
    const lx = s * (unit.tier === 2 ? 0.56 : 0.47),
      lw = unit.tier === 2 ? 0.19 : 0.137
    for (const [zz, ly] of [
      [nz, frontY],
      [rz, rearY],
    ]) {
      chamfer(metal, [lx, ly, zz], lw + 0.035, 0.071, 0.035, rubber, 0.012)
      faceZ(metal, lx, ly, zz + Math.sign(zz) * 0.019, lw, 0.043, lens, Math.sign(zz))
      faceZ(lit, lx, ly, zz + Math.sign(zz) * 0.026, lw * 0.93, 0.037, color, Math.sign(zz), 2)
      faceZ(
        lit,
        lx,
        ly,
        zz + Math.sign(zz) * 0.031,
        lw * 0.42,
        0.02,
        s < 0 ? 0xcde9ff : 0xffd3da,
        Math.sign(zz),
        2,
      )
    }
    // Patrol and armored response have mount-specific guards; other units keep
    // the actual production fascia and get compact grille equipment instead.
    if (kit.guard === 'patrol' || kit.guard === 'heavy') {
      const heavy = kit.guard === 'heavy',
        bx = s * (heavy ? 0.48 : 0.39),
        bz = p.front_end + 0.068
      const by = heavy ? 0.47 : 0.36,
        topY = heavy ? 0.91 : 0.68,
        r = heavy ? 0.054 : 0.035
      chamfer(metal, [bx, by + 0.03, bz - 0.065], 0.14, 0.17, 0.19, rubber, 0.02)
      tube(metal, [bx, by, bz - 0.065], [bx, by + 0.08, bz + 0.11], r, dark)
      tube(metal, [bx, by + 0.08, bz + 0.11], [bx, topY, bz + 0.056], r, dark)
      tube(metal, [bx, topY, bz + 0.056], [bx, topY - 0.025, bz - 0.057], r, dark)
      chamfer(metal, [bx, (by + topY) * 0.5, bz + 0.09], 0.077, 0.22, 0.042, rubber, 0.012)
      if (heavy) {
        tube(metal, [bx, topY - 0.045, bz + 0.02], [s * 0.83, topY - 0.1, bz - 0.09], 0.041, satin)
        tube(metal, [s * 0.83, topY - 0.1, bz - 0.09], [s * 0.83, by + 0.08, bz - 0.12], 0.041, dark)
        // Close-fit reinforced running boards, not wider collision hulls.
        chamfer(metal, [s * 0.93, 0.29, 0], 0.13, 0.09, 1.65, rubber, 0.025)
      }
    }
  }
  if (kit.guard === 'patrol' || kit.guard === 'heavy') {
    const heavy = kit.guard === 'heavy',
      w = heavy ? 0.96 : 0.78,
      z = p.front_end + 0.144
    for (const y of heavy ? [0.5, 0.75, 0.88] : [0.44, 0.61])
      tube(metal, [-w * 0.5, y, z], [w * 0.5, y, z], heavy ? 0.042 : 0.029, satin)
  }
  // Fin/aerial and rear-facing antenna base, individually styled to match roof length.
  const tailZ = p.sail + 0.19,
    ax = unit.tier === 2 ? 0.3 : 0.24
  chamfer(metal, [ax, p.height - 0.017, tailZ], 0.095, 0.071, 0.16, trim, 0.022)
  if (kit.aerial > 0.2)
    tube(metal, [ax, p.height + 0.015, tailZ], [ax, p.height + kit.aerial, tailZ - 0.11], 0.012, rubber)
  else
    chamfer(metal, [ax, p.height + kit.aerial * 0.22, tailZ], 0.052, kit.aerial * 0.58, 0.14, rubber, 0.012)
  // Small reflective unit markings on the lower bumper. Distinct color for each division.
  for (const s of [-1, 1])
    metal.box([s * 0.7, 0.42, -p.rear_end - 0.027], 0.156, 0.048, 0.019, RGB(unit.spec.stripe))
  return { metal, red, blue, ruby, ice }
}
