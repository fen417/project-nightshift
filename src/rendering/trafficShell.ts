import { sideBow, starterGlass, glassRing } from './starterGlazing'
import { wrapProxy } from './printUV'
import { vertoLamps } from './vertoLamps'
import { soraTrim } from './soraTrim'
import { velisTrim } from './velisTrim'
import { ionTrim } from './ionTrim'
import { oriaTrim } from './oriaTrim'
import { ionRibbon, oriaRibbon, velisRibbon } from '../../shared/vinylShapes'
import { yarixLamp } from './yarixLamps'
import bow from '../../shared/glazing.json'
import bodyProfiles from '../../shared/bodyProfiles.json'
import { dimensions, highRoof, models, stock, wheelRadius, type Build } from '../../shared/catalog'
import { clamp, ground, type Pose } from '../../shared/roads'
import { sign } from './cityAtlas'
import { Batch, pt, RGB, type Point } from './geometry'
import { appendNeonKit } from './neonKit'
import { appendBodyTuning } from './bodyTuning'
import { film, presetFilms } from './studioTrim'

const black = 0x080c15,
  metal = 0x647180,
  red = 0xff0919,
  ice = 0xb4eaff
const mix = (a: number, b: number, k: number) => a + (b - a) * k

// Medium-distance traffic, the far silhouette and the parked cars use the
// Blender sections. Keep every change of slope at the same wheelbase station.
export function trafficShell(b: Build, far = false) {
  const body = new Batch(),
    glass = far ? body : new Batch()
  const inside = new Batch(),
    labels = new Batch(),
    effects = new Batch()
  const shape = models[b.id].shape,
    p = bodyProfiles[shape]
  const fit = starterGlass(shape)
  const van = shape === 'verto'
  const kaddy = shape === 'kaddy'
  const volf = shape === 'volf' || kaddy
  const mpv = van || kaddy
  const sora = shape === 'coupe'
  const velis = shape === 'gt'
  const ion = shape === 'sport'
  const oria = shape === 'sedan'
  const coupe = sora || velis || ion
  const fittedLights = coupe || oria
  const frontPower = 'roof_front_power' in p ? p.roof_front_power : 3
  const tall = highRoof(shape),
    doors = tall || oria
  const radius = wheelRadius(shape),
    scale = dimensions[shape][1]
  const paint = RGB(b.paint),
    accent = RGB(b.accent)
  const tint = b.tint === 2 ? 0x02050c : b.tint ? 0x071223 : 0x234058
  const rear = van ? -2.035 : -p.rear_end + 0.049,
    nose = p.front_end - 0.03
  const back = van ? p.back : Math.max(p.back, rear + 0.112)
  const wheel = radius + p.gap,
    run = (1.015 * wheel) / scale
  const stations = [rear, back, p.screen, nose, 0]
  for (const axle of [-1.34, 1.34]) {
    if (far) stations.push(axle)
    else {
      stations.push(axle - run - 0.016, axle + run + 0.016)
      for (let i = 0; i <= 12; i++) stations.push(axle - run * Math.cos((i * Math.PI) / 12))
    }
  }
  if (!far) stations.push(rear + 0.075, -0.64, 0.58, nose - 0.14)
  const rows = [...new Set(stations)].sort((a, b) => a - b)
  const deck = (z: number) =>
    z > p.screen
      ? mix(
          p.belt,
          p.nose,
          ((z - p.screen) / (nose - p.screen)) *
            (shape === 'verto' ? 1.08 - (0.08 * (z - p.screen)) / (nose - p.screen) : 1),
        )
      : z < back
        ? mix(p.belt + p.kick, van ? p.boot + p.dip - 0.03 : p.boot, (back - z) / (back - rear))
        : p.belt + (p.kick * (p.screen - z)) / (p.screen - back)
  const width = (z: number) => {
    const flare = clamp(1 - Math.abs(Math.abs(z) - 1.34) * 1.8)
    const bevel = clamp(1 - Math.min(z - rear, nose - z) / 0.31)
    return 0.932 + p.haunch * flare - bevel * 0.084 + (b.body === 1 ? 0.042 : 0)
  }
  const edge = (z: number) =>
    (tall ? 0.834 : 0.81) + 0.016 * Math.exp(-((z + 0.55) ** 2)) - 0.024 * clamp((Math.abs(z) - 1.55) / 0.62)
  const rib = (z: number, s: number): Point[] => {
    const d = Math.abs(Math.abs(z) - 1.34)
    const bottom =
      !far && d <= run + 0.0001 ? radius + wheel * Math.sqrt(Math.max(0, 1 - (d / run) ** 2)) : p.clearance
    const w = width(z),
      h = deck(z)
    // On the Verto the ends of the sill sit well above its centre. Lower
    // the shoulder before closing the end face to avoid a folded tailgate.
    const drop = van ? p.dip * clamp((-z - 1.54) / 0.41) : 0
    const shoulder = Math.max(h - 0.063 - drop, bottom + 0.038)
    const pts: Point[] = [[s * (w - 0.019), bottom, z]]
    if (!far) pts.push([s * w, mix(bottom, shoulder, 0.53), z])
    pts.push([s * (w - 0.012), shoulder, z], [s * edge(z), h, z], [0, h + 0.03 - (z <= back ? p.dip : 0), z])
    return pts
  }
  const window = (s: number, u: number, v: number): Point => {
    const foot = mix(back, p.screen, u),
      z = mix(foot, mix(p.sail, p.crown, u), v)
    const top = p.height - 0.036 - p.front_drop * u ** frontPower - p.rear_drop * (1 - u) ** 3
    return [
      s * (mix(edge(z), p.roof_width, v) + sideBow(shape) * Math.sin(v * Math.PI)),
      mix(deck(foot), top, v) + p.lift * Math.sin(v * Math.PI),
      z,
    ]
  }
  const lampY = {
    yarix: 0.79,
    volf: 0.94,
    verto: 0.817,
    kaddy: 0.881,
    hatch: 0.786,
    suv: 0.825,
    gt: 0.754,
    coupe: 0.802,
    sedan: 0.752,
    sport: 0.732,
    fastback: 0.758,
  }[shape]
  const headY = van ? 0.601 : p.nose - (tall ? 0.107 : 0.092)
  // Preserve the roof roll and tapered side windows at traffic distance.
  const roofSteps = shape === 'yarix' ? (far ? 6 : 12) : far ? (volf || van ? 4 : 2) : 6,
    windowSteps = shape === 'yarix' ? (far ? 4 : 8) : volf ? (far ? 4 : 5) : van || fittedLights ? (far ? 2 : 5) : far ? 1 : 3
  for (const s of [-1, 1]) {
    let prev = rib(rear, s)
    for (let i = 1; i < rows.length; i++) {
      const z = rows[i],
        current = rib(z, s)
      for (let j = 0; j < current.length - 1; j++) {
        const top = j === current.length - 2
        if (top && z > back && z <= p.screen) continue
        const finish = top && z > p.screen && (b.hood === 1 || b.hood === 2) ? accent : paint
        if (top && shape === 'verto' && z > p.screen) {
          // The inner end of the bonnet starts farther forward than its wings.
          // Use the same UV samples as the front glass, including on far LOD.
          const cap = (row: Point[], u: number): Point => {
            const [x, y, z] = row[j]
            const f = 1 - u * u,
              t = clamp((z - p.screen) / (nose - p.screen))
            return [x * u, y + 0.03 * f, z + bow.vertoCowl * f * (1 - t) ** 2]
          }
          const cuts = far ? 2 : 4
          for (let k = 0; k < cuts; k++) {
            const a = 1 - k / cuts,
              b = 1 - (k + 1) / cuts
            body.quad(cap(prev, a), cap(current, a), cap(current, b), cap(prev, b), finish, 1)
          }
        } else body.quad(prev[j], current[j], current[j + 1], prev[j + 1], finish, 1)
      }
      if (!far && Math.abs(Math.abs(z) - 1.34) < run + 0.019) {
        body.beam(prev[0], current[0], b.body === 1 ? 0.03 : 0.012, b.body === 1 ? accent : paint, 1)
        body.quad(
          prev[0],
          current[0],
          [s * 0.56, current[0][1], z],
          [s * 0.56, prev[0][1], rows[i - 1]],
          black,
        )
      }
      prev = current
    }
    // Continuous end faces, including the sloping tailgate sill.
    for (const z of [rear, nose]) {
      const section = rib(z, s)
      const centre = (i: number): Point => [0, section[i][1], z]
      for (let j = 0; j < section.length - 3; j++)
        body.quad(section[j], section[j + 1], centre(j + 1), centre(j), paint, 1)
      body.quad(section.at(-2)!, section.at(-1)!, centre(section.length - 3), section.at(-3)!, paint, 1)
    }
    const top = (u: number): Point => {
      const [, y, z] = window(s, u, 1)
      return [0, y + 0.045, z]
    }
    for (let i = 1; i <= roofSteps; i++) {
      const u = (i - 1) / roofSteps,
        t = i / roofSteps
      body.quad(window(s, u, 1), window(s, t, 1), top(t), top(u), b.roof ? accent : paint, 1)
      if (far && (volf || van)) {
        const drip = (station: number): Point => {
          const pt = window(s, station, 0.945)
          pt[0] += s * 0.016
          return pt
        }
        body.quad(drip(u), drip(t), window(s, t, 1), window(s, u, 1), paint, 1)
      }
    }
    // Split side windows exactly at the C-pillar. The two MPVs have a
    // quarter light behind the rear door or a small fixed pane up front.
    const limit = (v: number) =>
      (mix(p.quarter_base, p.quarter_head, v) +
        (ion ? 0.061 * (1 - v) ** 4 - 0.09 * Math.sin(Math.PI * v) : coupe ? 0.29 * (1 - v) ** 5 - 0.17 * Math.sin(Math.PI * v) :
          shape === 'yarix' || van || volf ? p.fillet * ((1 - v) ** 8 + v ** 9) - 0.042 * Math.sin(Math.PI * v) : 0) -
        mix(back, p.sail, v)) /
      (mix(p.screen, p.crown, v) - mix(back, p.sail, v))
    const base = (v: number) => window(s, limit(v), v)
    const post = (z: number, v: number) =>
      window(s, (z - mix(back, p.sail, v)) / (mix(p.screen, p.crown, v) - mix(back, p.sail, v)), v)
    // Model-specific stamped aperture even before the GLB arrives, or at far LOD.
    // No coplanar glass under the cowl: separate surfaces also keep the cockpit clear.
    const front = (u: number, v: number, layer: number): Point => {
      const [w, t] = glassRing(fit!, u, v, layer)
      const [x, y, z] = window(s, 1, t),
        centre = 1 - w * w
      return [
        x * w,
        y + centre * mix(0.03, 0.045, t),
        z +
          centre *
            (bow.front * Math.sin(Math.PI * t) + (shape === 'verto' ? bow.vertoCowl * (1 - t) ** 2 : 0)),
      ]
    }
    if (fit) {
      const h = far ? 2 : 4,
        w = far ? 2 : 4
      for (let i = 0; i < w; i++) {
        const a = i / w,
          b = (i + 1) / w
        for (let j = 0; j < h; j++) {
          const v = j / h,
            t = (j + 1) / h
          glass.quad(front(a, v, 0), front(b, v, 0), front(b, t, 0), front(a, t, 0), tint, 2)
        }
        for (const v of [0, 1])
          for (const band of [0, 1]) {
            const painted = band === 1 && v === 1
            body.quad(
              front(a, v, band),
              front(b, v, band),
              front(b, v, band + 1),
              front(a, v, band + 1),
              painted ? paint : black,
              painted ? 1 : 0,
            )
          }
      }
      for (let j = 0; j < h; j++)
        for (const band of [0, 1]) {
          const v = j / h,
            t = (j + 1) / h
          body.quad(
            front(1, v, band),
            front(1, t, band),
            front(1, t, band + 1),
            front(1, v, band + 1),
            band ? paint : black,
            band ? 1 : 0,
          )
        }
    }
    for (let j = 1; j <= windowSteps; j++) {
      const v = (j - 1) / windowSteps,
        t = j / windowSteps
      if (shape === 'yarix') {
        const corner = (h: number) => post(mix(back, p.sail, h) + 0.12 * Math.sin(Math.PI * h) ** 2, h)
        body.quad(corner(v), base(v), base(t), corner(t), paint, 1)
        glass.quad(window(s, 0, v), corner(v), corner(t), window(s, 0, t), tint, 2)
      } else body.quad(window(s, 0, v), base(v), base(t), window(s, 0, t), paint, 1)
      const aPost = (f: number) =>
        oria ? post(mix(p.screen, p.crown, f) - 0.085 - 0.063 * (1 - f), f) :
        coupe ? post(mix(p.screen, p.crown, f) - 0.113 - 0.163 * (1 - f) ** 2, f) : fit
          ? post(mix(p.screen, p.crown, f) - fit.post - 0.082 * (1 - f) ** 6 - 0.085 * f ** 8, f)
          : window(s, 1, f)
      if (mpv || oria) {
        // Leave the rear quarter and both black posts in the silhouette.
        // A single broad pane would cut a visible gap under the curved roof.
        const c = (h: number, side: number) =>
          post(oria ? -0.967 + 0.157 * h + 0.017 * side : kaddy ? p.jamb + 0.024 * side : -1.147 + 0.008 * h + 0.046 * side, h)
        const b = (h: number, side: number) => post(oria ? -0.13 - 0.047 * h + 0.047 * side : p.post - 0.006 * h + 0.063 * side, h)
        glass.quad(base(v), c(v, -1), c(t, -1), base(t), tint, 2)
        body.quad(c(v, -1), c(v, 1), c(t, 1), c(t, -1), black)
        glass.quad(c(v, 1), b(v, -1), b(t, -1), c(t, 1), tint, 2)
        body.quad(b(v, -1), b(v, 1), b(t, 1), b(t, -1), kaddy ? paint : black, kaddy ? 1 : 0)
        glass.quad(b(v, 1), aPost(v), aPost(t), b(t, 1), tint, 2)
      } else if (shape === 'volf' || coupe) {
        // The Plus roof and side rail peak BETWEEN the A/C posts. A single
        // glass quad spanning the entire side cut that peak off on far LOD;
        // an extruded square B-post made medium LOD wider than the real shell.
        const edgeB = (h: number, side: number): Point => {
          const pt = post(p.post - (ion ? 0.007 : sora ? 0.013 : velis ? 0.04 : 0.076) * h + (coupe ? 0.019 : 0.067) * side, h)
          pt[0] += s * 0.013 // painted window garnish; do not place a seam wire on the glass
          return pt
        }
        glass.quad(base(v), edgeB(v, -1), edgeB(t, -1), base(t), tint, 2)
        body.quad(edgeB(v, -1), edgeB(v, 1), edgeB(t, 1), edgeB(t, -1), black)
        glass.quad(edgeB(v, 1), aPost(v), aPost(t), edgeB(t, 1), tint, 2)
      } else glass.quad(base(v), aPost(v), aPost(t), base(t), tint, 2)
      if (fit || fittedLights) body.quad(aPost(v), window(s, 1, v), window(s, 1, t), aPost(t), paint, 1)
      for (const end of [0, 1]) {
        if (end && fit) continue
        const mid = (f: number): Point => {
          const [, y, z] = window(s, end, f)
          return [
            0,
            y + mix(end ? 0.03 : 0.03 - p.dip, 0.045, f),
            z + (end ? bow.front : -bow.rear) * Math.sin(Math.PI * f),
          ]
        }
        if (ion && !end) {
          const border = (h: number): Point => {
            const a = window(s, end, h), b = mid(h)
            return [a[0] * 0.59, mix(b[1], a[1], 0.59), mix(b[2], a[2], 0.59)]
          }
          body.quad(window(s, end, v), border(v), border(t), window(s, end, t), paint, 1)
          glass.quad(border(v), mid(v), mid(t), border(t), tint, 2)
          if (!far) body.beam(mid(t - 0.091), border(t - 0.091), 0.026, 0x2c343d, 13)
        } else glass.quad(window(s, end, v), mid(v), mid(t), window(s, end, t), tint, 2)
        if (!far) body.beam(window(s, end, v), window(s, end, t), 0.039, paint, 1)
      }
      if (!far) {
        body.beam(base(v), base(t), 0.021, black)
        if (doors && !volf && !van && !oria)
          body.beam(
            post(p.post, v),
            post(p.post, t),
            0.044,
            shape === 'yarix' ? paint : black,
            shape === 'yarix' ? 1 : 0,
          )
        if (shape === 'volf') {
          body.beam(post(-1.018 - 0.039 * v, v), post(-1.018 - 0.039 * t, t), 0.018, black)
        }
        if (shape === 'suv') body.beam(post(-1.19, v), post(-1.19, t), 0.037, paint, 1)
        if (fit?.quarter) {
          // Clip divider to the A-post: do not run a black line onto the roof.
          const z = (f: number) => mix(fit.quarter, kaddy ? 0.81 : van ? 0.743 : p.crown - 0.062, f)
          const visible = (f: number) => z(f) < aPost(f)[2]
          if (visible(v)) {
            let last = t
            if (!visible(t)) {
              let lo = v,
                hi = t
              for (let n = 0; n < 12; n++) {
                const k = (lo + hi) * 0.5
                if (visible(k)) lo = k
                else hi = k
              }
              last = lo
            }
            body.beam(post(z(v), v), post(z(last), last), 0.018, black)
          }
        }
      }
    }
    if (volf) {
      // The rub strips are an important side landmark, even at traffic distance.
      const guard = (z: number, dy: number): Point => [
        s * (width(z) + 0.005),
        (kaddy ? 0.624 : 0.507 + 0.035 * clamp((0.74 - z) / 1.58)) + dy,
        z,
      ]
      for (const [a, b] of [
        [kaddy ? -0.836 : -0.857, p.post - 0.045],
        [p.post - 0.03, kaddy ? 0.817 : 0.797],
      ])
        body.quad(guard(a, -0.024), guard(b, -0.024), guard(b, 0.024), guard(a, 0.024), black)
    }
    if (kaddy) {
      // The guide rail and the adjacent door handles remain visible when
      // the full seven-seat body swaps to its closed traffic shell.
      const rail = (z: number, y: number): Point => [s * (width(z) + 0.009), y, z]
      for (const [a, b] of [[-1.984, -1.34], [-1.34, p.jamb]])
        body.quad(rail(a,.948), rail(b,.948), rail(b,.972), rail(a,.972), black)
      if (!far) for (const z of [-0.185,0.118])
        body.box(rail(z,0.888),0.037,0.031,0.196,paint,1)
    }
    if (van) {
      vertoLamps(body, s, nose, rear, far)
      const guard = (z: number, dy: number): Point => [
        s * (width(z) + 0.005),
        0.461 - 0.037 * z + dy,
        z,
      ]
      for (const [a, b] of [[-0.963, p.post - 0.01], [p.post + 0.012, 0.916]]) {
        body.quad(guard(a, -0.019), guard(b, -0.019), guard(b, 0.019), guard(a, 0.019), paint, 1)
        if (!far) body.quad(guard(a, -0.023), guard(b, -0.023), guard(b, -0.019), guard(a, -0.019), black)
      }
    }
    if (oria) oriaTrim(body, s, nose, rear, paint, far)
    if (sora) soraTrim(body, s, nose, rear, b.wing, far)
    if (ion) ionTrim(body, s, nose, rear, paint, far)
    if (velis) velisTrim(body, s, nose, rear, far)
    if (far) {
      if (van || fittedLights) continue
      const lamp = (z: number, x: number, y: number, w: number, h: number, color: number, k: number) =>
        body.quad([s * x, y, z], [s * (x + w), y, z], [s * (x + w), y + h, z], [s * x, y + h, z], color, k)
      if (kaddy) {
        lamp(rear - 0.012, 0.689, 0.71, 0.152, 0.336, red, 4)
        lamp(rear - 0.015, 0.694, 0.827, 0.141, 0.108, 0xababab, 0)
        lamp(nose + 0.012, 0.457, headY - 0.03, 0.377, 0.114, ice, 3)
        lamp(nose + 0.012, 0, headY - 0.054, 0.449, 0.125, black, 0)
        continue
      }
      if (shape === 'volf') {
        lamp(rear - 0.012, 0.445, 0.864, 0.156, 0.132, red, 4)
        lamp(rear - 0.012, 0.654, 0.862, 0.201, 0.163, red, 4)
        lamp(nose + 0.012, 0.511, headY + 0.007, 0.342, 0.117, ice, 3)
        continue
      }
      const stack = shape === 'suv'
      lamp(
        rear - 0.012,
        stack ? 0.646 : 0.438,
        lampY - (stack ? 0.158 : 0.067),
        stack ? 0.194 : 0.404,
        stack ? 0.316 : 0.134,
        red,
        4,
      )
      if (shape === 'yarix') yarixLamp(body, s, nose, p.nose, s < 0 ? 6 : 7)
      else lamp(nose + 0.012, 0.394, headY - 0.059, 0.44, 0.128, ice, 3)
      continue
    }
    body.beam(window(s, 0, 0), window(s, 1, 0), 0.021, black)
    for (let i = 1; i <= roofSteps; i++)
      body.beam(window(s, (i - 1) / roofSteps, 1), window(s, i / roofSteps, 1), 0.032, paint, 1)
    if (fit) {
      // Fallback's tail is shortened at the bumper, so use the authored rear
      // datum for the longitudinal mirror station, not its clipped tail station.
      const v = fit.mountV
      const z = mix(mix(p.back, p.screen, fit.mount), mix(p.sail, p.crown, fit.mount), v)
      const foot = post(z, v),
        y = foot[1] + fit.rise
      if (fit.doorFoot) {
        body.beam(
          [s * width(z), deck(z) - fit.doorFoot, z + 0.018],
          [s * 0.976, y - 0.02, z - 0.013],
          0.043,
          kaddy ? black : paint,
          kaddy ? 0 : 1,
        )
      } else body.beam(foot, [s * 1.014, y, z + 0.01], 0.032, black)
      body.box(
        [s * 1.028, y, z + 0.005],
        fit.lens * 2.3,
        kaddy ? 0.18 : 0.12,
        0.148,
        shape === 'yarix' || kaddy ? black : paint,
        shape === 'yarix' || kaddy ? 0 : 1,
      )
      body.box([s * 1.028, y, z - 0.071], fit.lens * 2, kaddy ? 0.154 : 0.088, 0.009, metal, 8)
    } else if (velis) {
      body.beam([s * 0.851, 0.855, 0.387], [s * 1.02, 0.961, 0.318], 0.033, black)
      body.box([s * 1.024, 0.964, 0.328], 0.222, 0.117, 0.127, black)
      body.box([s * 1.024, 0.964, 0.263], 0.202, 0.096, 0.009, metal, 8)
    } else if (sora) {
      body.beam([s * 0.839, 0.876, 0.484], [s * 1.02, 0.981, 0.379], 0.038, black)
      body.box([s * 1.025, 0.984, 0.392], 0.227, 0.12, 0.114, black)
      body.box([s * 1.026, 0.984, 0.333], 0.205, 0.092, 0.012, metal, 8)
    } else if (!ion && !oria) {
      const y = p.belt + 0.068,
        z = p.screen - 0.296
      body.beam([s * 0.815, y - 0.05, z], [s * 1.025, y, z - 0.053], 0.034, black)
      body.box([s * 1.018, y, z - 0.055], 0.182, 0.103, 0.143, paint, 1)
      body.box([s * 1.018, y, z - 0.131], 0.159, 0.079, 0.012, metal, 8)
    }
    body.box(
      [s * 0.919, p.clearance + 0.029, 0],
      0.116,
      b.body === 1 ? 0.124 : 0.062,
      2 * (1.34 - run),
      b.skirts > 0 && b.skirts < 3 ? accent : black,
    )
    for (const door of oria ? [-1.008, -0.132] : doors ? [p.jamb, p.post] : [p.jamb]) {
      body.box([s * width(door + 0.186), deck(door) - 0.128, door + 0.186], 0.045, 0.031, 0.172, metal, 8)
      // Near proxy: a flush, sub-centimetre shaded groove following the
      // actual rib instead of a round raised wire crossing the body.
      const linePoint = (z: number, y: number): Point => {
        const section = rib(z, s)
        const i = y < section[1][1] ? 0 : 1
        const t = clamp((y - section[i][1]) / Math.max(.001, section[i+1][1] - section[i][1]))
        return [mix(section[i][0],section[i+1][0],t) + s*.004,y,z]
      }
      const lower = Math.max(rib(door,s)[0][1] + .012, Math.abs(door) < .82 ? .25 : 2*radius+p.gap+.011)
      const upper = deck(door)-.073
      if (upper > lower) {
        for (let j=0;j<3;j++) {
          const a=mix(lower,upper,j/3), q=mix(lower,upper,(j+1)/3)
          body.quad(linePoint(door-.004,a),linePoint(door+.004,a),
            linePoint(door+.004,q),linePoint(door-.004,q),0x24272d)
        }
      }
    }
    if (shape === 'suv')
      body.box(
        [s * 0.574, p.height + 0.011, (p.crown + p.sail) / 2],
        0.058,
        0.059,
        p.crown - p.sail - 0.065,
        metal,
        8,
      )
    if ((velis || ion || oria) && (b.vinyl === 1 || b.vinyl === 2)) {
      for (const j of [0, 1]) {
        const pt = (i: number, edge: number): Point => {
          const [z, y] = (ion ? ionRibbon : oria ? oriaRibbon : velisRibbon)(j, i / 6, edge)
          return [s * (width(z) + 0.006), y, z]
        }
        for (let i = 0; i < 6; i++)
          body.quad(pt(i, 0), pt(i, 1), pt(i + 1, 1), pt(i + 1, 0), accent, b.vinyl === 2 ? 3 : 1)
      }
    } else if (sora && (b.vinyl === 1 || b.vinyl === 2)) {
      const pt = (z: number, y: number): Point => [s * (width(z) + 0.005), y, z]
      for (const [a, h] of [[0.327, 0.684], [0.315, 0.557]])
        body.quad(pt(0.71, a), pt(0.71, a + 0.004), pt(-0.949, h), pt(-0.949, h - 0.064),
          accent, b.vinyl === 2 ? 3 : 1)
    } else if (b.vinyl > 0 && b.vinyl < 4)
      for (let j = 0; j < 3; j++) {
        const z = -0.8 + j * 0.26,
          x = s * (b.body === 1 ? 0.99 : 0.95)
        body.quad(
          [x, 0.34, z],
          [x, 0.34, z + 0.17],
          [x, 0.761, z + 0.57],
          [x, 0.761, z + 0.4],
          accent,
          b.vinyl === 2 ? 3 : 1,
        )
      }

    const signal = s < 0 ? 6 : 7
    const unit = (x: number, y: number, z: number, w: number, h: number, c: number, k = 0) =>
      body.box([s * x, y, z], w, h, 0.023, c, k)
    const ring = (x: number, y: number, z: number, r: number, color: number, k: number) => {
      const q = (i: number, d: number): Point => [
        s * x + Math.cos((i * Math.PI) / 6) * d,
        y + Math.sin((i * Math.PI) / 6) * d,
        z,
      ]
      for (let i = 0; i < 12; i++)
        body.quad(q(i, r), q(i + 1, r), q(i + 1, 0.53 * r), q(i, 0.53 * r), color, k)
    }
    const lz = rear - 0.029
    if (kaddy) {
      unit(0.766, 0.881, rear - 0.009, 0.169, 0.351, 0x801625)
      for (const y of [0.767, 0.993]) unit(0.766, y, lz, 0.151, 0.102, red, 4)
    } else if (shape === 'volf') {
      // Two separate leaves: the small white core moves with the tailgate.
      unit(0.525, 0.93, rear - 0.009, 0.204, 0.158, 0x691b22)
      unit(0.755, 0.944, rear - 0.01, 0.243, 0.182, 0x691b22)
      ring(0.524, 0.93, lz, 0.067, red, 4)
      ring(0.751, 0.944, lz, 0.086, red, 4)
    } else if (shape === 'hatch') {
      unit(0.721, lampY, rear - 0.009, 0.241, 0.254, 0x520919)
      ring(0.721, lampY, lz, 0.099, red, 4)
    } else if (shape === 'suv') {
      unit(0.746, lampY, rear - 0.009, 0.215, 0.324, 0x66081d)
      unit(0.816, lampY, lz, 0.047, 0.238, red, 4)
      for (const dy of [-0.058, 0.015, 0.085]) unit(0.732, lampY + dy, lz, 0.165, 0.032, red, 4)
    } else if (shape === 'yarix') {
      const corner = (x: number, h: number, d: number): Point => [s * x, h, rear + d]
      body.quad(
        corner(0.548, 0.749, -0.012),
        corner(0.864, 0.773, -0.012),
        corner(0.859, 0.94, -0.012),
        corner(0.562, 0.927, -0.012),
        0xaf2633,
        4,
      )
      body.quad(
        corner(0.864, 0.773, -0.012),
        corner(0.921, 0.844, 0.18),
        corner(0.926, 0.929, 0.19),
        corner(0.859, 0.94, -0.012),
        0xa62c37,
        4,
      )
      body.quad(
        corner(0.563, 0.861, -0.023),
        corner(0.856, 0.891, -0.023),
        corner(0.854, 0.929, -0.023),
        corner(0.572, 0.918, -0.023),
        0xa8b9be,
        8,
      )
    } else if (!van && !fittedLights) {
      unit(0.656, lampY, rear - 0.009, 0.423, 0.191, 0x540716)
      for (let i = 0; i < 3; i++) {
        const x = s * (0.46 + i * 0.111),
          slant = shape === 'fastback' ? 0 : 0.077 * s
        body.quad(
          [x, lampY - 0.062, lz],
          [x + 0.061 * s, lampY - 0.062, lz],
          [x + slant + 0.061 * s, lampY + 0.064, lz],
          [x + slant, lampY + 0.064, lz],
          red,
          4,
        )
      }
      if (shape !== 'fastback') unit(0.254, lampY - 0.051, lz, 0.507, 0.023, red, 4)
    }
    const stack = shape === 'suv'
    if (kaddy) {
      unit(0.766, 0.851, lz - 0.012, 0.151, 0.051, 0xeaffff, 5)
      unit(0.766, 0.912, lz - 0.012, 0.151, 0.051, 0xff7711, signal)
    } else if (shape === 'volf') {
      unit(0.524, 0.93, lz - 0.012, 0.045, 0.045, 0xeaffff, 5)
      unit(0.751, 0.944, lz - 0.012, 0.05, 0.049, 0xff7711, signal)
    } else if (!van && !fittedLights) {
      unit(stack ? 0.733 : 0.582, lampY + (stack ? -0.122 : 0.09), lz - 0.012, 0.103, 0.034, 0xeaffff, 5)
      unit(0.79, lampY + (stack ? 0.125 : 0.089), lz - 0.012, 0.106, 0.044, 0xff7711, signal)
    }
    const inner = kaddy ? 0.456 : shape === 'volf' ? 0.493 : shape === 'yarix' ? 0.486 : 0.436
    const lens = (x: number, y: number, d: number): Point => [s * x, headY + y, nose + d]
    if (shape !== 'yarix' && !van && !fittedLights) body.quad(
      lens(inner, -0.082, 0.016),
      lens(0.873, -0.081, 0.016),
      lens(0.836, tall ? 0.112 : 0.093, 0.022),
      lens(inner - 0.02, 0.042, 0.018),
      0x111923,
    )
    if (!kaddy) unit(0.734, van ? 0.572 : 0.437, rear - 0.03, 0.194, 0.029, 0xb02b1a)
    if (van && s < 0) {
      body.beam([0.156, 0.995, back - 0.002], [-0.501, 1.032, back + 0.004], 0.012, black)
    } else if (tall && s < 0)
      body.beam(
        [0.09, p.belt + p.kick + 0.019, rear + 0.03],
        [s * 0.466, p.belt + p.kick + 0.087, rear + 0.108],
        0.012,
        black,
      )
    if (shape === 'yarix') yarixLamp(body, s, nose, p.nose, signal)
    else if (volf) {
      const optics = kaddy ? [[0.702, headY + 0.027, 0.08], [0.542, headY + 0.011, 0.058]]
        : [[0.761, headY + 0.058, 0.073], [0.609, headY + 0.045, 0.052]]
      for (const [x, y, r] of optics) {
        ring(x,y,nose+.029,r,metal,8)
        ring(x,y,nose+.034,r*.76,0xb3c6d9,24)
        ring(x,y,nose+.041,r*.39,ice,3)
      }
    } else if (shape === 'hatch') {
      ring(.723, headY, nose + .030, .124, metal, 8)
      ring(.723, headY, nose + .035, .124 * .71, 0xb3c6d9, 24)
      ring(.723, headY, nose + .042, .124 * .42, ice, 3)
    } else if (!van && !fittedLights) {
      const z=nose+.043
      const lamps = shape==='suv' ? [[.59,.05],[.74,.05]] : [[.66,.066]]
      for (const [x,r] of lamps) {
        ring(x,headY+.012,z,r*1.19,0x788598,8)
        ring(x,headY+.012,z+.004,r*.83,0xadc2d2,24)
        ring(x,headY+.012,z+.011,r*.41,ice,3)
      }
      // Low, thin running-light guide; the dark surrounding lens is visible
      // even at proxy distance, rather than one solid white bumper rectangle.
      body.quad(lens(inner+.026,-.049,.044),lens(.824,-.046,.044),
        lens(.824,-.027,.045),lens(inner+.026,-.031,.045),ice,3)
    }
    if (shape !== 'yarix' && !van && !velis && !ion && !oria) {
      if (volf) unit(0.553, headY + (kaddy ? 0.047 : 0.006), nose + 0.049, 0.059, 0.04, 0xff7711, signal)
      else if (!sora) unit(0.79, headY - 0.067, nose + 0.052, 0.115, 0.038, 0xff7711, signal)
      unit(0.683, p.clearance + 0.156, nose + 0.035, 0.283, 0.139, black)
      if (tall) ring(0.689, p.clearance + 0.155, nose + 0.065, 0.045, ice, 3)
    }
    if (s === 1 && !fittedLights) {
      const y = headY + 0.016
      const slim = shape === 'yarix' || shape === 'verto'
      const h = slim ? 0.061 : 0.102
      const a = kaddy ? 0.46 : shape === 'volf' ? 0.503 : shape === 'verto' ? 0.462 : 0.39
      body.quad(
        [-a + 0.054, y - h, nose + 0.032],
        [a - 0.054, y - h, nose + 0.032],
        [a, y + h * 0.5, nose + 0.027],
        [-a, y + h * 0.5, nose + 0.027],
        black,
      )
      unit(0, y + h * 0.5, nose + 0.036, 2 * a, 0.014, metal, 8)
      if (!slim) unit(0, y - h * 0.33, nose + 0.035, 2 * a - 0.073, 0.014, metal, 8)
      ring(0, y, nose + 0.063, 0.063, metal, 8)
      ring(0, p.plate + 0.154, rear - 0.037, 0.05, metal, 8)
    }
    if (!tall || s < 0) {
      const outlet = van ? 0.414 : sora ? 0.585 : velis ? 0.611 : ion ? 0.612 : oria ? 0.644 : tall ? 0.561 : 0.662
      const y = van ? 0.139 : sora ? 0.214 : velis ? 0.215 : ion ? 0.285 : oria ? 0.224 : p.clearance + 0.081
      if (ion) {
        for (const u of [0.535, 0.687]) {
          ring(u, y, rear - 0.067, 0.058, metal, 8)
          ring(u, y, rear - 0.071, 0.044, black, 0)
        }
      } else if (velis) {
        ring(0.536, y, rear - 0.06, 0.059, metal, 8)
        ring(0.685, y, rear - 0.058, 0.059, metal, 8)
      } else if (!oria) ring(outlet, y, rear - 0.06, van ? 0.026 : tall ? 0.052 : 0.081, metal, 8)
      // Two crossed ribbons meet the actual outlet. Their additive shader
      // stays dark until this car (not the whole scene) uses the reservoir.
      const x = s * outlet,
        z = van ? -2.028 : sora ? -2.254 : velis ? -2.132 : ion ? -2.161 : oria ? -2.215 : rear - 0.07
      effects.quad(
        [x - 0.09, y, z],
        [x + 0.09, y, z],
        [x + 0.18, y + 0.04, z - 0.99],
        [x - 0.18, y + 0.04, z - 0.99],
        0x56baff,
        6.25,
      )
      effects.quad(
        [x, y - 0.09, z],
        [x, y + 0.09, z],
        [x, y + 0.21, z - 0.99],
        [x, y - 0.14, z - 0.99],
        0x56baff,
        6.25,
      )
    }
    const x = s * (van ? 0.731 : 0.66),
      y0 = lampY - 0.627,
      z0 = rear - 0.123
    effects.quad(
      [x - 0.86, y0, z0],
      [x + 0.86, y0, z0],
      [x + 0.86, y0 + 1.254, z0],
      [x - 0.86, y0 + 1.254, z0],
      0xff1209,
      5,
    )
    for (let i = 0; i < 3; i++) {
      const x = 0.83 * s,
        z = rear - 0.195 - i * 0.63
      effects.quad(
        [x - 0.71, 0.012, z],
        [x + 0.71, 0.012, z],
        [x + 1.1, 1 + i * 0.14, z - 0.63],
        [x - 1.1, 1 + i * 0.14, z - 0.63],
        0x9ab9db,
        6,
      )
    }
    const shoulder = Math.min(0.991, p.height - 0.301)
    inside.box([s * 0.403, (shoulder + 0.436) / 2, -0.423], 0.475, shoulder - 0.436, 0.128, velis ? 0x8c472a : oria ? 0x543427 : 0x202535)
    inside.box([s * 0.403, shoulder + 0.068, -0.473], 0.239, 0.159, 0.127, velis ? 0x8c472a : oria ? 0x543427 : 0x161c27)
    inside.box([s * (ion ? 0.658 : 0.753), 0.565, 0], 0.073, 0.49, 1.6, 0x111825)
    if (b.wing > 0 && b.wing < 3 && !tall && !sora) {
      const y = oria ? (b.wing === 1 ? 1.219 : 1.113) : ion ? (b.wing === 1 ? 1.116 : 1.035) : velis ? (b.wing === 1 ? 1.205 : 1.095) : b.wing === 1 ? 1.115 : 1.228
      body.beam([s * 0.52, p.boot, rear + 0.3], [s * 0.52, y, rear + 0.154], 0.048, black)
      body.box([s * 0.497, y, rear + 0.125], 1.012, 0.038, 0.24, b.wing === 1 ? black : accent, 1)
      body.box([s * 0.987, y, rear + 0.13], 0.031, 0.139, 0.325, accent, 1)
    }
  }
  if (mpv) {
    const z = p.sail - 0.045
    const h = p.height - 0.036 - p.rear_drop
    for (const s of [-1,1]) {
      body.quad([0,h+.041,z-.021],[s*.7,h+.004,z-.021],[s*.7,h+.008,z+.065],[0,h+.051,z+.065],paint,1)
      body.quad([0,h+.041,z-.021],[s*.7,h+.004,z-.021],[s*.7,h-.028,z-.019],[0,h+.009,z-.019],paint,1)
    }
    if(!far) body.box([0,h+.028,z-.022],.295,.022,.012,red,4)
  }
  if (b.service) {
    body.box([0, p.height + 0.09, -0.36], b.service === 'taxi' ? 0.48 : 1.156, 0.154, 0.211, 0xff9725, 3)
    body.box([0, p.height + 0.035, -0.36], 1.21, 0.056, 0.251, black)
  }
  if (!far) {
    const plateY = oria ? 0.45 : p.plate
    body.box([0, plateY, rear - 0.026], sora ? 0.459 : van ? 0.536 : 0.612, van ? 0.145 : 0.193, 0.045, black)
    sign(labels, { x: 0, z: rear - 0.056, yaw: 0 }, plateY, sora ? 0.414 : 0.514, 0, sora ? 0.17 : 0.141)
    if (!van) {
      body.box([0, p.clearance + 0.116, rear + 0.058], 1.752, 0.139, 0.202, b.rear > 0 && b.rear < 3 ? accent : black)
      if (!velis && !ion && !oria) body.box([0, p.clearance + 0.198, nose + 0.016], 0.931, 0.227, 0.056, black)
      body.box(
        [0, p.clearance + 0.033, nose - 0.061],
        1.78,
        0.073,
        b.front > 0 && b.front < 3 ? 0.393 : 0.238,
        b.front > 0 && b.front < 3 ? accent : black,
      )
    } else {
      for (const s of [-1, 1]) {
        for (const [z, key] of [[nose, b.front], [rear, b.rear]]) {
          if (key < 1 || key > 2) continue
          const tip = z + Math.sign(z) * (key === 2 ? .083 : .044)
          body.quad([0, 0.145, tip], [s * 0.9, 0.143, tip], [s * 0.906, 0.199, z], [0, 0.191, z],
            key === 1 ? accent : paint, 1)
        }
      }
    }
    if (b.hood === 2)
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const z = mix(p.screen, nose, 0.23 + i * 0.12)
          body.box([s * 0.421, deck(z) + 0.031, z], 0.32, 0.029, 0.059, black)
        }
    if (tall && b.wing > 0 && b.wing < 3)
      body.box([0, p.height - 0.02, p.sail - 0.081], 1.547, 0.072, b.wing === 1 ? 0.264 : 0.45, accent, 1)
  }
  body.quad(
    [-0.81, p.clearance, rear],
    [0.81, p.clearance, rear],
    [0.81, p.clearance, nose],
    [-0.81, p.clearance, nose],
    black,
  )
  // Carry the corner return through the bumper, lamps and glass together.
  // Leave the wheel openings fixed even on the short hatchbacks.
  const wrap = (m: Batch) => {
    for (let i = 0; i < m.pos.length; i += 3) {
      const x = Math.abs(m.pos[i]),
        y = m.pos[i + 1],
        z = m.pos[i + 2]
      const end = z > 0 ? nose : -rear
      const lock = 1.34 + run
      const t = clamp((Math.abs(z) - lock) / (end - lock))
      if (!t) continue
      const r = p.roundness * (z > 0 ? 0.81 : 0.56)
      const offset =
        r * (0.29 * x * x + 0.71 * x ** 4) +
        0.047 * clamp((p.clearance + 0.18 - y) / 0.18) +
        0.048 * clamp((y - (z > 0 ? p.nose : p.boot) + 0.164) / 0.16)
      m.pos[i + 2] -= Math.sign(z) * Math.min(offset, (end - lock) * 0.79) * t
    }
  }
  wrap(body)
  body.refreshNormals()
  if (!far) {
    wrap(glass)
    glass.refreshNormals()
    wrap(labels)
  }
  // Editable and preset films stay visible on network opponents using the
  // procedural shell as well. Intersect only painted triangles in this LOD.
  const layers = [...presetFilms(b), ...(b.layers ?? [])]
  if (layers.length) {
    const paintIndices = body.idx.filter((_, i, all) => {
      const t = i - i % 3
      return [all[t], all[t+1], all[t+2]].every(j => body.col[j*4+3] === 1)
    })
    const asset = [{name:'paint',positions:Float32Array.from(body.pos),normals:Float32Array.from(body.norm),
      indices:Uint32Array.from(paintIndices)}]
    for (const [i, layer] of layers.entries()) {
      const f = film(asset, b, layer, i), start = body.pos.length/3
      for (let j=0;j<f.positions.length;j+=3) {
        body.pos.push(f.positions[j],f.positions[j+1],f.positions[j+2])
        body.norm.push(f.normals[j],f.normals[j+1],f.normals[j+2])
        body.col.push((f.color>>16)/255,((f.color>>8)&255)/255,(f.color&255)/255,f.kind)
        body.uv.push(f.uvs?.[2*j/3] ?? 0,f.uvs?.[2*j/3+1] ?? 0)
      }
      for (const j of f.indices) body.idx.push(start+j)
    }
  }
  // Already in fitted body coordinates; don't bend the rail a second time.
  appendBodyTuning(body,b,far)
  appendNeonKit(body, b)
  if (b.graphics?.length) {
    wrapProxy(body, b.id)
    if (!far) wrapProxy(glass, b.id)
  }
  return { body, glass, inside, labels, effects }
}

// Parked cars bake the ground elevation into the city batch. The drag
// convoy uses the same body and wheel geometry in local space with lamps on.
export function parkedCar(batch: Batch, pose: Pose, id: number, paint: number) {
  trafficBody(batch, pose, id, paint, ground(pose.x, pose.z), false)
}
export function convoyCar(batch: Batch, id: number, paint: number) {
  trafficBody(batch, { x: 0, z: 0, yaw: 0 }, id, paint, 0, true)
}
function trafficBody(batch: Batch, pose: Pose, id: number, paint: number, elevation: number, lit: boolean) {
  const shape = models[id].shape,
    [sx, sz] = dimensions[shape]
  const y = elevation + 0.122
  const { body } = trafficShell(stock(id), true)
  const mapped = (i: number) => pt(pose, y + body.pos[i + 1], sx * body.pos[i], sz * body.pos[i + 2])
  const colors = [black, paint, 0x142231, lit ? ice : 0xb3cad1, lit ? red : 0x961f27]
  for (let i = 0; i < body.pos.length; i += 12) {
    const mode = body.col[(i / 3) * 4 + 3]
    batch.quad(mapped(i), mapped(i + 3), mapped(i + 6), mapped(i + 9), colors[mode], lit && (mode === 3 || mode === 4) ? 2 : 0)
  }
  const radius = wheelRadius(shape)
  for (const s of [-1, 1])
    for (const axle of [-1.34, 1.34]) {
      const point = (j: number, r: number, w: number) =>
        pt(
          pose,
          y + radius + Math.cos((j * Math.PI) / 6) * r,
          s * (sx * 0.83 + w),
          sz * axle + Math.sin((j * Math.PI) / 6) * r,
        )
      for (let i = 0; i < 12; i++) {
        batch.quad(
          point(i, radius, -0.117),
          point(i + 1, radius, -0.117),
          point(i + 1, radius, 0.132),
          point(i, radius, 0.132),
          black,
        )
        batch.quad(
          point(i, radius, 0.132),
          point(i + 1, radius, 0.132),
          point(i + 1, radius * 0.7, 0.133),
          point(i, radius * 0.7, 0.133),
          black,
        )
      }
      for (let i = 0; i < 6; i++)
        batch.quad(
          point(2 * i, radius * 0.7, 0.133),
          point(2 * i + 1, radius * 0.7, 0.133),
          point(2 * i + 2, radius * 0.7, 0.133),
          point(0, 0, 0.134),
          metal,
        )
    }
}
