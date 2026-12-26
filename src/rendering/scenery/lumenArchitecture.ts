// Ground-floor tenants are dressed by lumenStreet(s); the fixed shell never
// blocks their sight lines. A few world-space batches per block, no mesh, light,
// texture or material per room. Fragment-shaded window cells have a metre scale.
import { lumenPiers, roofPlant } from './cityElevations'
import { type LumenParcel } from '../../../shared/lumenParcels'
import { offset } from '../../../shared/roads'
import { Front } from '../frontage'
import { Batch } from '../geometry'
import type { Landscape } from './kit'
import { lumenFacadeDetail } from './lumenMasonry'
import { addFacadeProfiles } from './facadeProfiles'
import { galleryStreet } from './facadeGallery'
import { articulatedWall, roofTriangles } from './facadeVolumes'

type V = [number, number]
const metal = 0x40515d,
  zinc = 0x71808a,
  roof = 0x374149
const clay = [0x8b574a, 0x8d6a57, 0x77615a, 0x9a7359, 0x886a63]
const limestone = [0xad9b86, 0x8c938f, 0x9b8c79, 0x99958c]
const glass = [0x37586a, 0x345753, 0x444d64, 0x4d5556, 0x3a5364]

// Clip the four corners independently. All UVs, including bevels, are
// measured on the actual face so a chamfer cannot stretch a whole storey.
function cut(w: number, d: number, x: number, z: number, r: number): V[] {
  const l = x - w / 2,
    t = z - d / 2,
    h = x + w / 2,
    b = z + d / 2,
    rr = Math.min(w * 0.17, d * 0.19, r)
  if (r < 0.95)
    return [
      [l + rr, t],
      [h - rr, t],
      [h, t + rr],
      [h, b - rr],
      [h - rr, b],
      [l + rr, b],
      [l, b - rr],
      [l, t + rr],
    ]
  // Curved corner in plan rather than a beveled rectangular cube. Three
  // broad, actual glass chords give the reflected facade a changing normal.
  const loop: V[] = [
    [l + rr, t],
    [h - rr, t],
  ]
  const arc = (cx: number, cz: number, angle: number, last = true) => {
    for (let j = 1; j <= (last ? 3 : 2); j++) {
      const q = angle + (j * Math.PI) / 6
      loop.push([cx + rr * Math.cos(q), cz + rr * Math.sin(q)])
    }
  }
  arc(h - rr, t + rr, -Math.PI / 2)
  loop.push([h, b - rr])
  arc(h - rr, b - rr, 0)
  loop.push([l + rr, b])
  arc(l + rr, b - rr, Math.PI / 2)
  loop.push([l, t + rr])
  arc(l + rr, t + rr, Math.PI, false)
  return loop
}
function solid(
  a: Front,
  loop: V[],
  lo: number,
  hi: number | number[],
  color: number,
  tag = 1,
  top = roof,
  recessTrim?: number,
) {
  const at = (i: number, upper: boolean) => {
    const [x, z] = loop[i]
    return a.at(x, upper ? (typeof hi === 'number' ? hi : hi[i]) : lo, z)
  }
  // Buildings on the same block face can be exactly coplanar, so the shader's
  // wall-plane seed alone repeats lit rooms. Advance by WHOLE shader cells
  // per address: occupancy varies, but mullion pitch and sill height never do.
  const cellScale = tag === 1 ? 0.54 : tag === 13 ? 0.37 : tag === 22 ? 0.58 : 0
  const address = Math.imul(Math.round(a.p.x * 27), 16381) ^ Math.imul(Math.round(a.p.z * 27), 65521)
  let u = cellScale ? ((address >>> 3) % 193) / cellScale : 0
  for (let i = 0; i < loop.length; i++) {
    const j = (i + 1) % loop.length,
      w = Math.hypot(loop[j][0] - loop[i][0], loop[j][1] - loop[i][1])
    const v0 = at(i, false),
      v1 = at(j, false),
      v2 = at(j, true),
      v3 = at(i, true)
    // Narrow return surfaces are stone/metal, never squashed window cells.
    const bevel = recessTrim !== undefined && w < 0.86
    const faceFront = loop[j][0] > loop[i][0] && Math.abs(loop[j][1] - loop[i][1]) < 0.18
    // The resident front glazing has physical sills and deep reveals. This
    // replaces the old wall in the driver-visible floors; no duplicate sheet
    // remains under it. Upper façades retain the shader window rhythm.
    const visibleFloors =
      recessTrim !== undefined &&
      lo < 15 &&
      (tag === 1 || tag === 13 || tag === 22) &&
      w >= 2.4 &&
      faceFront &&
      !bevel
    if (visibleFloors && typeof hi === 'number') {
      articulatedWall(a, loop[i], loop[j], lo, hi, color, tag, (address + i) & 3, 1)
    } else a.b.quad(v0, v1, v2, v3, bevel ? recessTrim : color, bevel ? 15 : tag, w, v3[1] - v0[1], u, lo)
    // Sloped crown: vertical shader coordinates follow absolute roof height.
    if (!(visibleFloors && typeof hi === 'number')) a.b.uv[a.b.uv.length - 3] = v2[1] - a.y
    u += w
  }
  if (recessTrim !== undefined) {
    for (const [i, j, k] of roofTriangles(loop)) {
      a.b.quad(at(i, true), at(j, true), at(k, true), at(k, true), top)
      a.b.idx.splice(-3)
    }
  } else {
    const center = loop.reduce((p, [x, z]) => [p[0] + x / loop.length, p[1] + z / loop.length] as V, [
      0, 0,
    ] as V)
    const ch = typeof hi === 'number' ? hi : hi.reduce((a, b) => a + b) / hi.length
    for (let i = 0; i < loop.length; i += 2)
      a.b.quad(
        a.at(center[0], ch, center[1]),
        at(i, true),
        at((i + 1) % loop.length, true),
        at((i + 2) % loop.length, true),
        top,
      )
  }
}
function shell(
  a: Front,
  x: number,
  z: number,
  w: number,
  d: number,
  l: number,
  h: number,
  c: number,
  tag = 1,
  r = 0.42,
) {
  solid(a, cut(w, d, x, z, r), l, h, c, tag)
}
const wall = (
  a: Front,
  x: number,
  z: number,
  w: number,
  d: number,
  lo: number,
  hi: number,
  c: number,
  k = 0,
) => a.box(x, (lo + hi) / 2, z, w, hi - lo, d, c, k)

export function buildLumenShell(b: Batch, p: LumenParcel) {
  const a = new Front(b, p.front, p.baseY),
    w = p.width,
    d = p.depth,
    h = p.height,
    seed = p.seed
  const street = galleryStreet(p)
  const brick =
    street === 'theatre'
      ? [0x8b5447, 0x92644e, 0x80564e][seed % 3]
      : street === 'exchange'
        ? [0x716d63, 0x8a8478, 0x837d73][seed % 3]
        : street === 'terrace'
          ? [0x646e65, 0x777b6b, 0x697c72][seed % 3]
          : clay[seed % clay.length]
  const stone =
    street === 'theatre'
      ? [0xb3987c, 0xa78970, 0xa1927d][seed % 3]
      : street === 'exchange'
        ? [0xb0aaa0, 0x969b97, 0xa5a59c][seed % 3]
        : street === 'terrace'
          ? [0x9eaa9d, 0xa7ac98, 0x969e8d][seed % 3]
          : limestone[(seed >> 3) % limestone.length]
  const glz = glass[(seed >> 9) % glass.length]
  if (p.forecourt) {
    // Butt joint at sidewalk elevation, not a coplanar plaza on top of it.
    a.box(0, -0.078, -p.forecourt / 2, w, 0.156, p.forecourt, 0x84858a, 10)
  }
  // A 2.4 m deep square shop arcade: shell sits BEHIND the counters and glass.
  // Sink the foundation through the terrain mesh (the road datum is 0.66 m above it).
  wall(a, 0, (d + 2.45) / 2, w - 0.18, d - 2.45, -1.1, 4.8, brick, 23)
  for (const s of [-1, 1]) wall(a, s * (w / 2 - 0.22), 1.24, 0.38, 2.48, -1.1, 4.8, stone)
  wall(a, 0, d / 2, w, d, 4.77, 5.13, stone)
  if (!p.shop) {
    // Quiet residential side entrances, not dark cut-outs intended for shops.
    wall(a, 0, 0.78, w - 1.1, 0.5, -1.1, 4.77, stone, 23)
    wall(a, 0, 0.42, 2.5, 0.42, 0, 3.2, metal, 22)
    for (const k of [-1, 1]) wall(a, k * w * 0.28, 0.49, w * 0.19, 0.11, 1.1, 3.48, glz, 13)
    wall(a, 0, 0.64, 5.5, 1.26, 3.32, 3.57, zinc)
  }
  const crown = p.style === 'lantern' || p.style === 'blade'
  const pl = crown ? 12.25 : p.style === 'court' ? 8.38 : p.style === 'loft' ? 6.57 : 8.8
  lumenPiers(a,w,pl,seed,p.style)
  // The street-facing mezzanine is carved into a rhythm of bays. Sloped
  // jambs lead into the setback glazing. Its cross section changes in plan,
  // so the car sees actual parallax and broad planes meeting at varied angles.
  const podium = cut(w - 0.28, d - 0.3, 0, d / 2, 0.42)
  const [left, right] = podium
  const n = w > 31 ? 4 : w > 19 ? 3 : 2
  const span = (right[0] - left[0]) / n
  const inset = crown ? 0.58 : p.style === 'loft' ? 0.36 : 0.47
  const panels: V[] = [left]
  for (let i = 0; i < n; i++) {
    const l = left[0] + i * span,
      r = l + span
    const edge = Math.min(0.24, span * 0.08)
    panels.push(
      [l + edge, left[1]],
      [l + edge + 0.28, left[1] + inset],
      [r - edge - 0.28, left[1] + inset],
      [r - edge, left[1]],
    )
  }
  panels.push(...podium.slice(1))
  solid(a, panels, 5.1, pl, crown ? stone : brick, p.style === 'loft' ? 23 : 1, roof, stone)
  shell(a, 0, d / 2, w - 0.14, d - 0.1, pl - 0.22, pl + 0.015, stone, 15, 0.45)
  const z = d * 0.52,
    s = seed % 2 === 0 ? -1 : 1
  if (p.row === 4 && p.col === 3 && p.side === 'north' && p.index === 0) {
    // The hotel porte-cochère, held up by a pair of thin bronze columns.
    wall(a, 0, -1.88, w * 0.78, 4.0, 4.48, 4.85, metal)
    for (const end of [-1, 1]) wall(a, end * w * 0.34, -3.66, 0.27, 0.27, 0, 4.51, 0xae895f)
    wall(a, 0, -3.88, w * 0.76, 0.13, 4.58, 4.72, 0xe8c795, 2)
  }
  switch (p.style) {
    case 'lantern': {
      // Fluted masonry shoulders give way to a slender, stepped crown and
      // translucent lantern; silhouette survives on the lowest preset.
      const levels = [pl, h * 0.68, h * 0.84, h * 0.935, h]
      const widths = [0.81, 0.64, 0.44, 0.24],
        depths = [0.76, 0.67, 0.53, 0.34]
      for (let i = 0; i < 4; i++) {
        const x = s * w * 0.038 * i,
          zz = z + d * 0.017 * i,
          l = levels[i],
          t = levels[i + 1]
        shell(
          a,
          x,
          zz,
          w * widths[i],
          d * depths[i],
          l,
          t,
          i === 3 ? 0xc0a173 : glz,
          i === 3 ? 22 : 1,
          1.3 - i * 0.17,
        )
        shell(
          a,
          x,
          zz,
          w * widths[i] + 0.25,
          d * depths[i] + 0.25,
          t - 0.49,
          t + 0.08,
          stone,
          0,
          1.3 - i * 0.17,
        )
        if (i < 2)
          for (const j of [-1, 1])
            wall(a, x + j * w * widths[i] * 0.374, zz - (d * depths[i]) / 2, 0.42, 0.64, l, t + 0.31, stone)
      }
      wall(a, s * w * 0.114, z + d * 0.051, 0.43, 0.45, h, h + 4.55, metal)
      wall(a, s * w * 0.114, z + d * 0.051, 0.23, 0.23, h + 4.55, h + 4.79, 0xcd4c39, 18)
      break
    }
    case 'blade': {
      // Two joined lobes: the glass face climbs diagonally to a bronze knife
      // edge against a lower, square circulation spine. No flat rectangular cap.
      const width = w * 0.64,
        depth = d * 0.78,
        x = -s * w * 0.102,
        zz = z + d * 0.017
      const path = cut(width, depth, x, zz, Math.min(d * 0.18, 3.2))
      const tops = path.map(([xx]) => h - (0.5 + ((xx - x) * s) / width) * 7.3)
      solid(a, path, pl, tops, glz, 22)
      for (let i = 0; i < path.length; i++) {
        const j = (i + 1) % path.length
        a.b.beam(
          a.at(path[i][0], tops[i] + 0.07, path[i][1]),
          a.at(path[j][0], tops[j] + 0.07, path[j][1]),
          0.11,
          zinc,
        )
      }
      const spineX = s * w * 0.322
      shell(a, spineX, z + d * 0.075, w * 0.21, d * 0.65, pl, h * 0.77, stone, 1, 1)
      shell(a, spineX, z + d * 0.075, w * 0.19, d * 0.61, h * 0.77, h * 0.81, metal, 11, 1)
      // Mechanical belt / recessed mid-air lobby line wraps the whole volume.
      shell(
        a,
        x,
        zz,
        width + 0.22,
        depth + 0.22,
        h * 0.59,
        h * 0.59 + 1.15,
        metal,
        12,
        Math.min(d * 0.18, 3.2),
      )
      break
    }
    case 'terrace': {
      roofPlant(a,s*w*.108,h+.175,z+d*.106,Math.min(w,d)*.157,seed)
      // Three stacks of receding apartment terraces; walkable ledges have
      // a slab and parapet, not an image pasted over a straight tower.
      const ds = [0.89, 0.7, 0.5],
        ws = [0.91, 0.79, 0.57],
        tops = [h * 0.57, h * 0.78, h]
      let low = pl
      for (let i = 0; i < 3; i++) {
        const x = s * w * 0.054 * i,
          zz = z + d * 0.053 * i
        shell(a, x, zz, w * ws[i], d * ds[i], low, tops[i], brick, 13, 1.0)
        shell(a, x, zz, w * ws[i] + 0.19, d * ds[i] + 0.19, tops[i] - 0.16, tops[i] + 0.18, stone, 0, 1.06)
        low = tops[i] + 0.18
      }
      break
    }
    case 'weave': {
      roofPlant(a,s*w*.145,h+.205,z-d*.025,Math.min(w,d)*.15,seed)
      // Offset vertical ribbons alternate around a shared stair core; depth
      // changes cast distinct shade rather than painting "balconies" flat.
      const x = s * w * 0.145
      shell(a, -x, z + d * 0.075, w * 0.49, d * 0.64, pl, h * 0.86, stone, 1, 1.1)
      shell(a, x, z - d * 0.025, w * 0.48, d * 0.76, pl, h, glz, 22, 1.95)
      shell(a, x, z - d * 0.025, w * 0.48 + 0.18, d * 0.76 + 0.18, h - 0.35, h + 0.21, zinc, 11, 1.95)
      for (let i = 0; i < 3; i++) {
        const lo = pl + ((h - pl) * (i + 0.4)) / 3
        wall(a, 0, z + d * 0.11, w * 0.5, d * 0.39, lo, lo + 1.45, stone)
      }
      if (p.row === 4 && p.col === 2 && p.side === 'south' && p.index === 0) {
        // Crown Gate: open bronze portal ties the two offset glass leaves together.
        for (const end of [-1, 1]) wall(a, end * w * 0.22, z, w * 0.06, d * 0.32, h * 0.8, h + 7, 0xb08c5e)
        wall(a, 0, z, w * 0.5, d * 0.32, h + 5.6, h + 7.3, 0xb08c5e)
        wall(a, 0, z - d * 0.162, w * 0.45, 0.11, h + 5.8, h + 6.13, 0xffcc87, 18)
      }
      break
    }
    case 'court': {
      // U-plan upper floors. Looking up the centre from the pavement reveals
      // the actual, darker courtyard at the back, with windows on its returns.
      const span = w * 0.239,
        off = w * 0.364
      for (const k of [-1, 1]) {
        const hi = k === s ? h : h - 1.6
        if(k===s) roofPlant(a,k*off,hi+.12,d*.48,Math.min(span*.42,2.44),seed)
        shell(a, k * off, d * 0.48, span, d * 0.77, pl, hi, brick, 13, 0.43)
        wall(a, k * off, d * 0.48, span + 0.18, d * 0.77 + 0.18, hi - 0.28, hi + 0.13, stone)
      }
      shell(a, 0, d * 0.77, w * 0.53, d * 0.24, pl, h - 1.24, stone, 13, 0.27)
      break
    }
    case 'exchange': {
      // A limestone-jacketed commercial palazzo and real copper clerestory.
      shell(a, 0, z, w * 0.94, d * 0.85, pl, h - 2.18, stone, 1, 0.65)
      shell(a, 0, z, w * 0.95, d * 0.87, h - 2.4, h - 1.83, stone, 15, 0.65)
      const edge = cut(w * 0.66, d * 0.57, 0, z, 0.89),
        inside = cut(w * 0.49, d * 0.36, 0, z, 0.66)
      for (let j = 0; j < edge.length; j++) {
        const n = (j + 1) % edge.length
        a.b.quad(
          a.at(edge[j][0], h - 1.82, edge[j][1]),
          a.at(edge[n][0], h - 1.82, edge[n][1]),
          a.at(inside[n][0], h, inside[n][1]),
          a.at(inside[j][0], h, inside[j][1]),
          0x527979,
          11,
        )
      }
      solid(a, inside, h - 0.03, h + 0.72, glz, 22)
      break
    }
    case 'loft': {
      // Two/three saw teeth facing the same direction: northlight sashes,
      // darker roofing and actual gable cheeks at both ends of each tooth.
      const roofY = h - 2.26
      shell(a, 0, z, w * 0.94, d * 0.86, pl, roofY, brick, 1, 0.36)
      const n = w > 31 ? 3 : 2,
        step = (w * 0.89) / n,
        front = z - d * 0.39,
        rear = z + d * 0.39
      for (let i = 0; i < n; i++) {
        const l = -w * 0.445 + i * step,
          r = l + step
        const arr: V[] = [
          [l, front],
          [r, front],
          [r, rear],
          [l, rear],
        ]
        // Tops lean to the right; the vertical glazing sits back near the seam.
        solid(a, arr, roofY, [roofY + 0.3, h, h, roofY + 0.3], 0x58818c, 22, metal)
      }
      break
    }
  }
}

type District = Pick<Landscape, 'detail'> & Partial<Pick<Landscape, 'far'>>
export function registerLumenArchitecture(ctx: District, parcels: readonly LumenParcel[]) {
  const baseGroups = new Map<string, LumenParcel[]>()
  const groups = new Map<string, LumenParcel[]>()
  for (const p of parcels) {
    const id = p.block + '-' + p.side
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id)!.push(p)
    if (ctx.far) {
      const key = p.row >= 4 || p.col >= 4 ? p.block : id
      if (!baseGroups.has(key)) baseGroups.set(key, [])
      baseGroups.get(key)!.push(p)
    }
  }
  if (ctx.far)
    for (const [id, lots] of baseGroups) {
      const shell = new Batch()
      for (const p of lots) buildLumenShell(shell, p)
      ctx.far(shell, 'Люмен · ' + id, false, lots.some((p) => p.height > 80) ? 770 : 520)
    }
  for (const [id, lots] of groups) {
    const bounds = lots.flatMap((p) =>
      [-1, 1].flatMap((s) => [0, p.depth].map((z) => offset(p.front, s * p.width * 0.5, z))),
    )
    const x = (Math.min(...bounds.map((v) => v.x)) + Math.max(...bounds.map((v) => v.x))) / 2
    const z = (Math.min(...bounds.map((v) => v.z)) + Math.max(...bounds.map((v) => v.z))) / 2
    const radius = 1 + Math.max(...bounds.map((v) => Math.hypot(v.x - x, v.z - z)))
    for (const t of [1, 2, 3] as const) {
      ctx.detail({
        id: 'lumen-upper-' + id + '-' + t,
        x,
        z,
        radius,
        minTier: t,
        reach: [0, 156, 99, 58][t],
        build(batch) {
          for (const p of lots) {
            lumenFacadeDetail(new Front(batch, p.front, p.baseY), p, t)
            if (t < 3) {
              const shell = new Batch()
              buildLumenShell(shell, p)
              addFacadeProfiles(batch, shell, p.front, p.depth, t === 1 ? 1 : 2)
            }
          }
        },
      })
    }
  }
}
