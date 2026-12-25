/**
 * Render-only details placed on the exact original freight/gantry factories.
 * No new lots, traffic blockers, light emitters or collision geometry.
 */
import { random } from '../../../shared/roads'
import type { Front } from '../frontage'
import type { Point } from '../geometry'
import { duct } from './kit'

const metal = 88
const zinc = 0x7d8584, cast = 0x414b52, iron = 0x4b5052, rust = 0x805643
const orange = 0xb97b4d, cream = 0xb5a28a, frame = 0x51626c
const paints = [0xb95144, 0x316381, 0xa17134, 0x537b78, 0x616a7a, 0x9b4134]

/** Matches streetscape.freight's seeded inventory exactly, including the RNG
 * step used by the original optional sign. Never add a door to empty air. */
export function freightInventory(seed: number) {
  const pick = random(seed), depth = pick() > .6 ? 2 : 1
  const boxes: { x: number; h: number; paint: number; labelled: boolean; level: number; column: number }[] = []
  for (let i = -1; i <= 1; i++) {
    const stack = depth + Math.floor(pick() * 2)
    for (let j = 0; j < stack; j++) {
      const paint = paints[Math.floor(pick() * paints.length)]
      const labelled = pick() > .6
      if (labelled) pick()
      boxes.push({ x: i * 6.74, h: j * 2.88 + 1.47, paint, labelled, level: j, column: i })
    }
  }
  return boxes
}
function tint(c: number, f: number) {
  return ((Math.min(255, Math.round((c >> 16) * f)) << 16) |
    (Math.min(255, Math.round(((c >> 8) & 255) * f)) << 8) |
    Math.min(255, Math.round((c & 255) * f)))
}
function beam(a: Front, p: Point, q: Point, width: number, color: number, tag = metal) {
  a.b.beam(a.at(...p), a.at(...q), width, color, tag)
}

/** ISO-style corner castings, welded perimeter rails, narrow faded inspection
 * panels. Keep the glass/sign from the original model unobstructed. */
export function freightFrame(a: Front, seed: number) {
  for (const { x, h, paint, column, level } of freightInventory(seed)) {
    const rim = tint(paint, .71)
    for (const s of [-1, 1]) {
      const y = h + s * 1.345
      a.box(x, y, -5.794, 6.48, .127, .135, rim, metal)
      for (const e of [-1, 1]) {
        a.box(x + e * 3.153, y, -5.815, .235, .19, .18, zinc, metal)
        a.panel(x + e * 3.153, y, -5.912, .112, .077, cast)
      }
    }
    // Exposed end columns receive the same corner rails on the uncovered side,
    // all the way to the back of the original 5.45m box.
    if (Math.abs(column) === 1) {
      const w = Math.sign(column)
      for (const s of [-1, 1])
        a.box(x + w * 3.286, h + 1.345 * s, -3, .105, .125, 5.42, rim, metal)
      a.box(x + w * 3.29, h, -.31, .095, 2.7, .16, rim, metal)
    }
    // Recessed smaller serial plate separated from the authored logo; no
    // invented unreadable billboard on the weathered container wall.
    a.panel(x - 2.61, h + .985, -5.741, .69, .19, tint(paint, .55))
    for (let j = 0; j < 3; j++)
      a.panel(x - 2.82 + .16 * j, h + .985, -5.746, .068, .078,
        (seed + level + j) % 4 ? cream : 0x9eaba9)
  }
}

/** Pressed sheet relief on the existing side, phase aligned to the stock
 * 25rad/m flutes. The two real folded faces catch different light. Texture
 * flutes remain a distant fallback; never cover an original logo or joint. */
export function freightRelief(a: Front, seed: number) {
  const wavelength = Math.PI * 2 / 25
  for (const { x, h, paint, labelled, level, column } of freightInventory(seed)) {
    const low = h - 1.27, high = h + 1.27
    // Upper containers preserve the same pressed-sheet silhouette, but
    // alternate geometric ribs with their original metric shader flutes.
    for (let j = 1; j * wavelength < 6.17; j += level > 0 ? 2 : 1) {
      const u = j * wavelength, pos = u - 3.28
      if (labelled && Math.abs(pos) < 2.07) continue
      // The base corrugated material is still visible between pressed ribs.
      // Use its exact metric UVs for the folded face's shader response.
      const w = .039
      const p = a.at(x + pos - w, low, -5.731),
        q = a.at(x + pos, low, -5.806),
        r = a.at(x + pos + w, low, -5.731),
        p2 = a.at(x + pos - w, high, -5.731),
        q2 = a.at(x + pos, high, -5.806),
        r2 = a.at(x + pos + w, high, -5.731)
      a.b.quad(p, q, q2, p2, tint(paint, .92), 11, w, high - low, u - w, .15)
      a.b.quad(q, r, r2, q2, tint(paint, .83), 11, w, high - low, u, .15)
    }
    // Weathered lock pads and stacking twist-locks are close-range geometry,
    // not yellow lines painted across the whole wall.
    for (const s of [-1, 1]) {
      const k = x + s * 3.16
      a.panel(k, h - 1.20, -5.917, .137, .045, rust)
      if (level > 0) a.box(k, h - 1.46, -5.78, .21, .052, .16, cast, metal)
    }
    if (Math.abs(column) === 1) {
      // Two vertical locking rods on the exposed outer end, inside the
      // existing footprint, with hinges attached to the real door skin.
      const s = Math.sign(column), ox = x + s * 3.335
      for (const z of [-4.46, -1.55]) {
        beam(a, [ox, low, z], [ox, high, z], .035, zinc)
        for (const y of [h - .91, h + .89])
          a.box(ox, y, z, .086, .13, .28, cast, metal)
        beam(a, [ox, h - .24, z], [ox, h - .24, z + .33], .038, zinc)
      }
    }
  }
}

const legX = (side: number, y: number) => side * (7.8 + (5.304 - 7.8) * (y - .72) / (19 - .72))

/** Main structural silhouette: gusseted portal legs, cross braces, bogie wheel
 * faces and two real steel runway flanges. Fit only the stock crane geometry. */
export function craneFrame(a: Front) {
  for (const side of [-1, 1]) {
    const outer = side * 7.8
    for (const z of [-4, 7]) {
      // Recessed grey bogie wheels peep out between the base chassis corners.
      // Radius/axle stay above ground and inside the original concrete pad.
      for (const t of [-1, 1]) {
        const x = outer + side * 1.76, y = .62, zz = z + t * 1.16
        duct(a.b, a.at(x, y, zz), a.at(x + side * .135, y, zz), .49, iron, 8, metal)
        a.box(x + side * .136, y, zz, .047, .42, .42, zinc, metal)
      }
      for (const y of [2.21, 18.43]) {
        const x = legX(side, y)
        a.box(x, y, z, 1.23, .33, 1.31, rust, metal)
      }
      // Seam flange following the existing angled box-leg, not an arbitrary
      // stripe. Outer edge remains within the original leg's cross section.
      beam(a, [legX(side, 2.37) + side * .35, 2.37, z - .30],
              [legX(side, 18.62) + side * .35, 18.62, z - .30], .08, orange)
    }
    // Bracing between the two stock feet on each side; this adds strength to
    // the otherwise empty side view while preserving the lifting window.
    beam(a, [legX(side, 5.62), 5.62, -4], [legX(side, 15.7), 15.7, 7], .15, frame)
    beam(a, [legX(side, 9.4), 9.4, 7], [legX(side, 18.42), 18.42, -4], .12, frame)
    a.box(side * 5.304, 18.58, 0, 1.94, .18, 44.5, rust, metal)
    a.box(side * 5.304, 20.21, 0, 1.82, .16, 44.45, orange, metal)
  }
  // Human-access ladder attached to the ocean-facing rear portal leg. Other
  // beam intersections stay clear of the existing load/cab and gantry stairs.
  for (const dz of [-.26, .26])
    beam(a, [legX(-1, 2.2) - .32, 2.2, 7 + dz],
            [legX(-1, 19.4) - .32, 19.4, 7 + dz], .046, zinc)
  for (let y = 2.45; y < 19.25; y += 1.2)
    beam(a, [legX(-1, y) - .325, y, 6.74], [legX(-1, y) - .325, y, 7.26], .046, zinc)
  // Runway cross support plates immediately below the existing long beams;
  // no duplicate luminous bar that could flatten the silhouette.
  for (const z of [-19.5, -9.7, 9.8, 19.5])
    a.box(0, 18.68, z, 10.7, .38, .42, frame, metal)
}

/** Guard cages, proper closely spaced ladder rungs, girder stiffeners and
 * junction fasteners. Restrained palette avoids glowing rust or toy colors. */
export function craneGear(a: Front) {
  for (let y = 2.85; y < 19.35; y += .4) {
    const step = Math.round((y - 2.45) / .4)
    if (step % 3 === 0) continue // Medium includes every third rung
    beam(a, [legX(-1, y) - .325, y, 6.74], [legX(-1, y) - .325, y, 7.26], .034, zinc)
  }
  for (let y = 4.8; y < 18.9; y += 2.35) {
    const centre = legX(-1, y) - .32
    const p = (t: number): Point => [centre - .43 * Math.sin(t * Math.PI / 4), y, 7 + .39 * Math.cos(t * Math.PI / 4)]
    for (let i = 0; i < 4; i++) beam(a, p(i), p(i + 1), .032, zinc)
  }
  for (const z of [6.7, 7.3])
    beam(a, [legX(-1, 4.8) - .61, 4.8, z], [legX(-1, 18.9) - .61, 18.9, z], .028, zinc)
  for (const side of [-1, 1]) {
    for (let z = -20; z <= 20; z += 4) {
      const x = side * 5.304
      // External stiffener face physically meets the upper and lower flange.
      a.box(x + side * .883, 19.31, z, .073, 1.49, .123, orange, metal)
      for (const y of [18.73, 19.87])
        a.box(x + side * .935, y, z, .055, .089, .105, zinc, metal)
    }
    for (const z of [-4, 7]) {
      for (const y of [2.21, 18.43]) {
        for (const h of [-.095, .095])
          for (const d of [-.46, .46])
            a.box(legX(side,y)+side*.65, y+h, z+d, .039, .074, .075, cast, metal)
      }
      // Hydraulic conduit follows the grounded leg; broad shadowed shape at
      // a distance, with two real elbows and capped attachment plates.
      beam(a, [legX(side, 2.52) + side*.42, 2.52, z + .33],
              [legX(side, 10.6) + side*.42, 10.6, z + .33], .052, cast)
      beam(a, [legX(side, 10.6) + side*.42, 10.6, z + .33],
              [legX(side, 10.85) + side*.27, 10.85, z + .12], .052, cast)
    }
  }
  // Existing hoist trolley gains an enclosed winch spool and separate wires.
  a.box(0, 20.94, -13, 4.94, .27, 2.91, iron, metal)
  for (const x of [-1.55, 1.55]) {
    duct(a.b, a.at(x - .32, 21.31, -13), a.at(x + .32, 21.31, -13), .52, cast, 8, metal)
    for (const zz of [-13.43, -12.57])
      beam(a, [x, 20.25, zz], [x, 13.56, zz], .024, zinc)
  }
}
