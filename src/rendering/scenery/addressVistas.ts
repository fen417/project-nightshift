import type { Front } from '../frontage'

// One-off, building-scale cues, not a scatter pass. All geometry joins the
// existing host batch and uses the shared city palette. No extra material,
// texture, light, collision proxy, draw submission or per-frame callback.
export const vistaIds = [
  'astra',
  'grand',
  'clock',
  'sails',
  'wintergarden',
  'signal',
  'meridian',
  'gates',
  'furnace',
] as const
export type VistaId = (typeof vistaIds)[number]
const bronze = 0x916d4a,
  slate = 0x354653,
  cream = 0xe6cc9b,
  amber = 0xffc072,
  pool = 0x68968d

export function addressVista(a: Front, id: VistaId, floor: number) {
  const at = (x: number, h: number, z: number) => a.at(x, floor + h, z)
  const box = (x: number, h: number, z: number, w: number, l: number, d: number, col: number, mat = 0) =>
    a.box(x, floor + h, z, w, l, d, col, mat)
  const post = (x: number, z: number, h: number, r = 0.26, col = bronze) => box(x, h / 2, z, r, h, r, col)
  const line = (
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    w: number,
    r: number,
    col: number,
    mat = 0,
  ) => a.b.beam(at(x, y, z), at(u, v, w), r, col, mat)
  switch (id) {
    case 'astra': {
      // Stepped, fluted fly tower: rose terracotta and a rising sun above the cinema marquee.
      // The back third is clear for the HVAC in the streamed roof pass.
      for (let i = -2; i <= 2; i++) {
        const x = i * 2.48,
          h = 10.1 - Math.abs(i) * 2.1
        box(x, h / 2, 7, 2.45, h, 4.2, Math.abs(i) === 1 ? 0x9f5a56 : 0x81434b)
        box(x, h - 0.04, 7, 2.49, 0.24, 4.42, cream)
        a.panel(x, floor + h * 0.55, 4.88, 0.19, h * 0.82, amber, 2)
      }
      break
    }
    case 'grand': {
      // A single inhabited lantern replaces the generic three-tier plant cover.
      // A different cut on each corner gives the warm glass real returns at oblique angles.
      const rim = [
        [-4, 7],
        [4, 7],
        [6.4, 9.4],
        [6.4, 15.5],
        [4, 17.9],
        [-4, 17.9],
        [-6.4, 15.5],
        [-6.4, 9.4],
      ]
      for (let i = 0; i < rim.length; i++) {
        const [x, z] = rim[i],
          [u, w] = rim[(i + 1) % rim.length]
        const q = (k: number, y: number, scale = 1) =>
          at((x + (u - x) * k) * scale, y, 12.45 + (z + (w - z) * k - 12.45) * scale)
        a.b.quad(q(0, 0), q(1, 0), q(1, 1.4), q(0, 1.4), bronze)
        a.b.quad(q(0, 1.4), q(1, 1.4), q(1, 4.5), q(0, 4.5), i % 3 === 0 ? 0xc58c5c : 0x8c7361, 20)
        line(x, 1.39, z, x, 4.56, z, 0.12, bronze)
        a.b.quad(q(0, 4.5, 1.08), q(1, 4.5, 1.08), q(1, 4.81, 1.08), q(0, 4.81, 1.08), cream)
        a.b.quad(q(0, 4.81, 1.08), q(1, 4.81, 1.08), q(1, 8.1, 0.08), q(0, 8.1, 0.08), 0x5b7470)
      }
      box(0, 8.1, 12.45, 1.16, 0.33, 1.05, bronze)
      box(0, 9.22, 12.45, 0.19, 2.0, 0.19, cream)
      break
    }
    case 'clock': {
      // One clock over the transit entrance. Elongated octagonal arch and a
      // light face remain legible without a new decal or an animated material.
      const x = 2.4,
        y = 8,
        z = 4.02
      box(x, 4.9, 5.25, 4.85, 9.8, 2.4, slate)
      const ring = (i: number, r: number, d: number) =>
        at(x + r * Math.cos((i * Math.PI) / 6), y + r * Math.sin((i * Math.PI) / 6), z + d)
      for (let i = 0; i < 12; i++) {
        a.b.quad(ring(i, 3.16, 0), ring(i + 1, 3.16, 0), ring(i + 1, 2.75, 0), ring(i, 2.75, 0), bronze)
        a.b.quad(ring(i, 2.75, 0), ring(i + 1, 2.75, 0), ring(i + 1, 0.08, 0), ring(i, 0.08, 0), cream, 2)
        a.b.quad(ring(i, 3.16, 0), ring(i + 1, 3.16, 0), ring(i + 1, 3.16, 1.25), ring(i, 3.16, 1.25), slate)
        if (i % 3 === 0) a.b.beam(ring(i, 2.16, -0.07), ring(i, 2.57, -0.07), 0.105, slate)
      }
      line(x, y, z - 0.13, x + 1.53, y + 1.13, z - 0.13, 0.17, slate)
      line(x, y, z - 0.13, x - 0.84, y + 0.9, z - 0.13, 0.19, slate)
      break
    }
    case 'sails': {
      // Paired tensile roofs, twisting between four masts like the sails offshore.
      for (let i = 0; i < 2; i++) {
        const x = -8.3 + i * 8.65
        for (const [u, z, h] of [
          [x, 9, 4.2],
          [x + 8, 9, 8.8],
          [x + 8, 21, 4.2],
          [x, 21, 8.8],
        ])
          post(u, z, h)
        const p = at(x, 4.17, 9),
          q = at(x + 8, 8.77, 9),
          r = at(x + 8, 4.17, 21),
          s = at(x, 8.77, 21)
        const m = at(x + 4, 4.94, 15),
          near = at(x + 4, 6.02, 9),
          east = at(x + 8, 6.02, 15),
          far = at(x + 4, 6.02, 21),
          west = at(x, 6.02, 15)
        const coral = i ? 0xe6c39c : 0xd68169
        a.b.quad(p, near, m, west, coral)
        a.b.quad(near, q, east, m, cream)
        a.b.quad(m, east, r, far, coral)
        a.b.quad(west, m, far, s, cream)
      }
      break
    }
    case 'wintergarden': {
      // Glazed, offset sawtooth roof; jade northlights face away from the warm sea.
      for (let i = 0; i < 3; i++) {
        const x = -8.25 + i * 5.5,
          u = x + 5.5,
          h = 4.7
        for (const z of [9, 22]) {
          a.b.quad(at(x, 0, z), at(u, 0, z), at(u, 1.6, z), at(x, h, z), pool, 20)
          line(x, h, z, u, 1.6, z, 0.1, cream)
        }
        a.b.quad(at(x, h, 9), at(u, 1.6, 9), at(u, 1.6, 22), at(x, h, 22), 0xa08064)
        a.b.quad(at(x, 0, 9), at(x, 0, 22), at(x, h, 22), at(x, h, 9), 0x77ada2, 20)
        line(x, h, 9, x, h, 22, 0.12, cream)
      }
      a.b.quad(at(8.25, 0, 9), at(8.25, 0, 22), at(8.25, 1.6, 22), at(8.25, 1.6, 9), pool)
      break
    }
    case 'signal': {
      // Strings run across the existing foremast, not onto the quay. Large
      // coloured signal flags form a chain, with daylight colours rather than neon.
      for (const side of [-1, 1]) {
        const z = side * 10,
          x = 58
        line(x, 8.75, 0, x, 5.85, z, 0.14, cream)
        line(x, 5.85, z, x, 0.12, z, 0.1, slate)
        for (let j = 0; j < 4; j++) {
          const lo = (j + 0.35) / 4.5,
            hi = (j + 0.94) / 4.5
          const dy = 0.9 + (j % 2) * 0.62
          const flag = (t: number, yoff: number) => at(x + (yoff ? 0.69 : 0), 8.75 - 2.9 * t - yoff, z * t)
          a.b.quad(
            flag(lo, 0),
            flag(hi, 0),
            flag(hi, dy * 0.7),
            flag(lo, dy),
            [0xf5bb52, 0xd5695e, 0xf1d4ab, 0x6698a8][j],
          )
        }
      }
      break
    }
    case 'meridian': {
      // Twin shutter halves cut a dark observation slit across the roof of
      // the survey hut. The dish remains the primary landmark.
      for (const s of [-1, 1]) {
        const end = s * 10,
          lip = s * 0.71
        a.b.quad(at(end, 2.3, -5.6), at(lip, 7.1, -5.6), at(lip, 7.1, 5.6), at(end, 2.3, 5.6), 0x90a59b)
        a.b.quad(at(end, 0, -5.6), at(end, 0, 5.6), at(end, 2.3, 5.6), at(end, 2.3, -5.6), slate)
        for (const z of [-5.6, 5.6])
          a.b.quad(at(end, 0, z), at(lip, 0, z), at(lip, 7.1, z), at(end, 2.3, z), pool)
        line(lip, 7.1, -5.6, lip, 7.1, 5.6, 0.15, cream)
      }
      break
    }
    case 'furnace': {
      // Painted shift stripe and huge stencilled II on the east furnace.
      // Set it on the broad return walls rather than over the orange tap bays.
      for (const side of [-1, 1]) {
        const wall = (z: number, h: number, out = 0) => at(side * (25.56 + out), h, z)
        const stripe = (z: number, u: number, h: number, v: number, d: number, col: number, out = 0) =>
          a.b.quad(wall(z, h, out), wall(u, h, out), wall(u + d, v, out), wall(z + d, v, out), col)
        stripe(4.25, 8.65, 0, 29, 11.8, 0xac694d)
        stripe(10.2, 11.65, 0, 29, 11.8, cream)
        for (const z of [23, 29.7]) stripe(z, z + 3.3, 9, 23, 0, 0xd9bd8a, 0.06)
      }
      break
    }
    case 'gates': {
      // A route-facing ribbon on three groups of bays. The notches give each
      // entrance a different pictogram even in a monochrome mirror.
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 72,
          z = -10.5,
          c = [0x63a5ad, 0xca8d61, 0x9486b1][i]
        // Ribs at 8 m off the vault centre are 31.3 m above the apron.
        for (const u of [x - 8, x + 8]) line(u, 0, z, u, 13.35, z, 0.13, bronze)
        box(x, 0.83, z, 21.8, 2.16, 0.32, slate)
        for (let j = 0; j <= i; j++) {
          const u = x + (j - i / 2) * 4
          a.b.quad(
            at(u - 2, 0.08, z - 0.2),
            at(u, 0.08, z - 0.2),
            at(u + 2.5, 1.59, z - 0.2),
            at(u + 0.5, 1.59, z - 0.2),
            c,
            2,
          )
        }
      }
      break
    }
  }
}
