import { highRoof, type Model } from '../../shared/catalog'
import { Batch, type Point } from './geometry'
import { padded, sweep, surface, type Joint } from './trimGeometry'
import { saddle, velisHeadrest } from './velisCabin'

type Shape = Exclude<Model['shape'], 'yarix' | 'volf' | 'verto' | 'kaddy'>
const vinyl = 0x1a2028,
  black = 0x0b0f14,
  satin = 0x9aa2ae
// Front head restraint height, second row shoulder station and rear head
// restraint height in the unscaled frame used to export the glazing.
const layout: Record<Shape, [number, number, number]> = {
  coupe: [1.162, -1.093, 1.028],
  fastback: [1.2, -1.163, 1.088],
  sedan: [1.257, -1.136, 1.102],
  gt: [1.154, 0, 0],
  sport: [1.044, 0, 0],
  hatch: [1.282, -1.304, 1.187],
  suv: [1.442, -1.318, 1.348],
}
// Outer fabric, centre insert and piping
const fabrics: Record<Shape, [number, number, number]> = {
  coupe: [0x191f28, 0x2d363d, 0x659e95],
  fastback: [0x1f2025, 0x363439, 0xae5538],
  gt: [saddle, 0x914a2b, 0xe6a479],
  sport: [0x1a1d24, 0x403036, 0xd4473f],
  sedan: [0x352b29, 0x664e3d, 0x97836d],
  hatch: [0x202736, 0x323c50, 0x518bb1],
  suv: [0x3f302a, 0x594035, 0xae8266],
}
export function seats(m: Batch, shape: Shape, raised: number) {
  const [top, station, limit] = layout[shape],
    [shell, cloth, thread] = fabrics[shape]
  const bucket = ['gt', 'sport', 'coupe', 'fastback'].includes(shape)
  const tall = highRoof(shape)
  const fabric = shape === 'hatch'
  const hide = fabric ? 28 : 23
  const pattern = shape === 'hatch' ? 27.82 : bucket ? 28.26 : 28.38
  const row = (z: number, count: number, high: number, hip: number, front = false) => {
    const sora = front && shape === 'coupe'
    const velis = front && shape === 'gt'
    const pitch = front ? 0.808 : count === 3 ? 0.45 : 0.574
    const width = front ? 0.252 : count === 3 ? 0.218 : 0.26
    const depth = front ? 0.234 : 0.192
    const recline = front ? (bucket ? 0.153 : 0.113) : 0.094
    const racing = front && bucket
    const rest = front ? 0.17 : 0.132
    const shoulder = high - rest - (racing ? -0.014 : front ? 0.026 : 0.012)
    const middle = (shoulder + hip) * 0.5,
      span = (shoulder - hip) * 0.5
    // The rear row has a continuous base carrying the folding backrests.
    if (!front) {
      padded(
        m,
        [0, hip - 0.194, z + recline + depth - 0.057],
        [Math.min(0.678, pitch * count * 0.5), 0.158, depth * 0.99],
        vinyl,
        23,
        0.39,
      )
      padded(
        m,
        [0, middle - 0.036, z + 0.01],
        [Math.min(0.68, pitch * count * 0.5), span, 0.056],
        shell,
        hide,
        0.51,
        ([a, b, c], _, t) => [a, b, c - recline * t * 0.5],
      )
    }
    const spine = (h: number) => z + (recline * (shoulder - h)) / (2 * span)
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) * 0.5) * pitch
      const side = Math.sign(x)
      const seatZ = spine(hip) + depth - 0.039
      const at = (dx: number, dy: number, dz: number): Point => [x + dx, dy, dz]
      const n = front ? 24 : 12
      // The coupe's shell narrows at the waist and opens into shoulder wings.
      const taper = (t: number) => sora
        ? 0.936 - 0.062 * t - 0.101 * t * t + 0.124 * Math.exp(-(((t - 0.58) / 0.28) ** 2))
        : 1 - 0.084 * t - (racing ? 0.135 : 0.061) * t * t
      const centre = width * (sora ? 0.633 : velis ? 0.64 : racing ? 0.673 : 0.696)
      // Reclined shell and lumbar insert, independent of the thigh support.
      padded(
        m,
        at(0, middle, spine(middle)),
        [width, span, 0.064],
        shell,
        hide,
        0.49,
        ([, y, d], u, t) => at(u * width * taper(t), y, d - recline * t * 0.5 + 0.013 * u * u),
        n,
      )
      // Grid the visible inserts in the direction of their quilting. The
      // outer edges roll under the bolsters. Stitches use the same section,
      // so they stay flush when the thickness or recline changes.
      const rows = front ? 28 : 14
      const panels = sora ? 5 : velis ? 7 : racing ? 4 : 3
      const cover = (back: boolean) => {
        const atCover = (u: number, v: number, extra = 0): Point => {
          const a = u * 2 - 1
          // Continuous chevrons across the cushion and back, rolling to
          // zero at their ends. Use the same coordinates for the stitching.
          const chevron = (sora ? 0.132 * (Math.abs(a) - 0.48) : velis ? 0.041 * a * a : 0) * Math.sin(Math.PI * v)
          const t = v * 2 - 1 + chevron
          const edge = Math.abs(a),
            end = Math.abs(t)
          const roll = 0.031 * edge ** 8 + 0.032 * end ** 12
          const seam = Math.sin(panels * v * Math.PI)
          const tuft = 0.005 * (seam * seam) - 0.0025 * Math.exp(-seam * seam * 9)
          const rise = 0.012 * a * a + tuft - roll + extra
          if (back) {
            const y = middle - 0.008 + span * 0.913 * t
            return at(
              a * centre * (1 - 0.052 * t - 0.12 * end ** 7),
              y,
              spine(y) + 0.091 + rise + 0.018 * Math.exp(-(((t + 0.44) / 0.38) ** 2)),
            )
          }
          return at(
            a * centre * (1 - 0.074 * end ** 6),
            hip + 0.022 + 0.018 * t + rise,
            seatZ + 0.01 + depth * 0.948 * t,
          )
        }
        surface(m, front ? 18 : 10, rows, atCover, cloth, pattern)
        if (!front) return
        for (let k = 1; k < panels; k++) {
          const v = k / panels
          const path = Array.from({ length: 15 }, (_, i): Joint => [
            ...atCover(0.039 + (i * 0.922) / 14, v, 0.002),
            0.0013,
          ])
          sweep(m, path, velis ? 0x6e361e : vinyl, hide, 5, [0, 1, 0])
        }
        for (const side of [0, 1]) {
          const u = side ? 0.923 : 0.077
          const line = Array.from({ length: rows - 1 }, (_, i): Joint => [
            ...atCover(u, (i + 1) / rows, 0.0009),
            0.00125,
          ])
          sweep(m, line, thread, hide, 5, [1, 0, 0])
        }
      }
      cover(true)
      padded(
        m,
        at(0, hip - 0.072, seatZ),
        [width, 0.076, depth],
        shell,
        hide,
        0.5,
        ([a, b, c], u, _, w) => [a, b + 0.018 * w + 0.019 * u * u, c],
        n,
      )
      cover(false)
      for (const s of [-1, 1]) {
        const bolster = sora ? 0.094 : velis ? 0.087 : racing ? 0.076 : front ? 0.05 : 0.032
        padded(
          m,
          at(s * width * 0.786, middle, spine(middle) + 0.054),
          [width * 0.217, span * 0.95, bolster],
          shell,
          hide,
          0.72,
          ([a, b, c], _, v) => [x + (a - x) * taper(v), b, c - recline * v * 0.46 + 0.014 * Math.cos(v * 4)],
          n,
        )
        padded(
          m,
          at(s * width * 0.79, hip - 0.013, seatZ),
          [width * 0.207, front ? 0.063 : 0.052, depth * 0.908],
          shell,
          hide,
          0.64,
          ([a, b, c], _, __, w) => [a, b + 0.024 * w, c],
          12,
        )
        if (front) {
          const line: Joint[] = []
          for (let k = 0; k <= 12; k++) {
            const t = -0.776 + k * 0.123,
              y = middle + span * t
            line.push([
              x + s * width * 0.753 * taper(t),
              y,
              spine(y) + 0.054 + 0.014 * Math.cos(t * 4) + bolster * (1 - Math.abs(t / 0.95) ** 2.77) ** 0.36,
              0.0018,
            ])
          }
          sweep(m, line, thread, 23, 5, [1, 0, 0])
          m.box(at(s * 0.166, hip - 0.204, seatZ - 0.008), 0.043, 0.043, 0.484, black)
          m.box(at(s * 0.166, hip - 0.179, seatZ - 0.017), 0.029, 0.016, 0.419, 0x4b505a, 13)
        }
      }
      const headZ = z + (racing ? 0.016 : 0.026),
        headH = high - (i === 1 && count === 3 ? 0.038 : 0)
      const wide = front ? 0.13 : 0.113
      if (!racing) {
        for (const s of [-1, 1]) {
          const xx = s * wide * 0.51
          m.beam(at(xx, shoulder - 0.036, z), at(xx, headH - 0.49 * rest, headZ), 0.008, satin, 13)
          padded(m, at(xx, shoulder - 0.003, z + 0.005), [0.017, 0.008, 0.02], vinyl, 23, 0.66, undefined, 12)
        }
      }
      if (velis) velisHeadrest(m, x, headH, z)
      else padded(
        m,
        at(0, headH - rest * 0.5, headZ),
        [wide, rest * 0.5, 0.066],
        shell,
        hide,
        0.62,
        ([a, b, c], u, t) => [x + (a - x) * (1 - 0.061 * t), b, c + 0.009 * t + 0.013 * u * u],
        n,
      )
      if (racing && !velis) {
        if (sora) {
          // A one-piece carbon back around the harness openings.
          surface(m, 14, 14, (u, v) => {
            const lateral = 2 * u - 1, t = v * 1.83 - 0.9
            const y = middle + span * t
            return at(lateral * width * taper(t) * 0.977, y,
              spine(y) - 0.074 + 0.068 * lateral ** 4 + 0.045 * t ** 8)
          }, 0x252c36, 14)
          // Three inset stitches on each headrest echo the light blades.
          for (const j of [-1, 0, 1]) {
            const a = 0.022 * j
            m.beam(at(a - 0.009, headH - 0.099, headZ + 0.065),
              at(a + 0.009, headH - 0.071, headZ + 0.068), 0.004, j === 1 ? thread : 0x97a2ad, 23)
          }
        }
        for (const s of [-1, 1]) {
          padded(
            m,
            at(s * 0.114, shoulder - 0.026, z + 0.025),
            [sora ? 0.067 : 0.056, 0.107, 0.065],
            shell,
            23,
            0.69,
            ([a, b, c], _, t) => [a - s * 0.032 * t, b, c + 0.019 * t],
            12,
          )
          if (sora)
            padded(m, at(s * 0.087, shoulder - 0.071, spine(shoulder - 0.071) + 0.107),
              [0.051, 0.023, 0.008], 0x747f88, 29, 0.54, undefined, 12)
          padded(
            m,
            at(s * 0.087, shoulder - 0.071, spine(shoulder - 0.071) + (sora ? 0.114 : 0.099)),
            [0.043, 0.016, 0.006],
            black,
            0,
            0.54,
            undefined,
            12,
          )
        }
      }
      const latch = x - (side || 1) * (width + 0.006)
      m.beam([latch, hip - 0.08, seatZ - 0.066], [latch, hip + 0.051, seatZ - 0.094], 0.018, black)
      padded(m, [latch, hip + 0.03, seatZ - 0.09], [0.023, 0.027, 0.033], vinyl, 23, 0.469, undefined, 12)
      padded(m, [latch, hip + 0.052, seatZ - 0.094], [0.021, 0.012, 0.03], 0xb32b23, 23, 0.51, undefined, 12)

      if (front) {
        padded(
          m,
          at(0, hip - 0.173, seatZ - 0.027),
          [width - 0.019, 0.038, depth * 0.863],
          vinyl,
          23,
          0.39,
          undefined,
          12,
        )
        if (!sora) {
          padded(
            m,
            at(0, hip + 0.127, spine(hip + 0.127) - 0.061),
            [0.176, 0.124, 0.018],
            vinyl,
            23,
            0.5,
            ([a, b, c], _, v) => [a, b, c - (0.062 * v * recline) / span],
            12,
          )
          m.beam(
            at(-0.159, hip + 0.235, spine(hip + 0.235) - 0.079),
            at(0.159, hip + 0.235, spine(hip + 0.235) - 0.079),
            0.003,
            shell,
            hide,
          )
        }
        padded(
          m,
          at(side * 0.242, hip - 0.084, seatZ - 0.103),
          [0.024, 0.03, 0.077],
          vinyl,
          23,
          0.61,
          undefined,
          12,
        )
      }
    }
  }
  row(shape === 'sport' ? -0.423 : shape === 'gt' ? -0.46 : -0.494, 2, top, 0.481 + raised * 0.8, true)
  if (station) row(station, bucket ? 2 : 3, limit, tall ? 0.494 + raised * 0.59 : bucket ? 0.411 : 0.464)
}
