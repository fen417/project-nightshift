import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Constants } from '@babylonjs/core/Engines/constants'
import { Batch, pt, type Point } from './geometry'
import { curbs, edge, facilityAt, facilityModel } from '../../shared/curbs'
import { crossing, areaOf, ground, offset, random, roads, type Pose } from '../../shared/roads'

const ads = [
  'NIGHTSHIFT',
  '港  •  LIORA',
  '→  →  →',
  '←  ←  ←',
  'NOVA   24',
  'T U R B O',
  'H A Z E',
  'APEX  //  09',
  'MIRAI   光',
  'P   PARK',
  'C I R C A',
  'METRO   M',
  'LIORA   FM',
  'SHIFT  OIL',
  'R A D I O',
  'FINISH',
]
export function cityAtlas(scene: Scene) {
  const t = new DynamicTexture('signage', { width: 1024, height: 1024 }, scene, true)
  const g = t.getContext() as CanvasRenderingContext2D
  const colors = ['#41dfff', '#ffc56b', '#4ff9d8', '#fff', '#ff4356', '#728aff', '#fa5de7']
  ads.forEach((name, i) => {
    const x = (i % 2) * 512,
      y = Math.floor(i / 2) * 128
    const col = colors[i % colors.length]
    g.fillStyle = '#081129'
    g.fillRect(x, y, 512, 128)
    g.fillStyle = col
    g.strokeStyle = col
    g.lineWidth = 6
    if (i === 2 || i === 3 || i === 15) {
      g.fillStyle = i === 15 ? 'white' : '#23fff3'
      g.fillRect(x, y, 512, 128)
      g.fillStyle = '#0a1723'
    } else g.strokeRect(x + 7, y + 7, 498, 114)
    g.font = 'italic 900 ' + (i === 2 || i === 3 ? 126 : 72) + 'px Arial, sans-serif'
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.fillText(name, x + 256, y + 68, 475)
  })
  t.update()
  return t
}
export function sign(b: Batch, p: Pose, y: number, w: number, id: number, h = w / 4) {
  b.quad(
    pt(p, y - h / 2, -w / 2),
    pt(p, y - h / 2, w / 2),
    pt(p, y + h / 2, w / 2),
    pt(p, y + h / 2, -w / 2),
    0xffffff,
    3,
    0.496,
    0.121,
    (id % 2) * 0.5 + 0.002,
    1 - (Math.floor(id / 2) + 1) * 0.125 + 0.002,
  )
}
const tints = [0x26cfff, 0xff933c, 0xa974ff, 0x28eed5]
let pick = random(603)
const lampColor = 0xffca85
const base = (p: Pose) => ground(p.x, p.z)
function glow(b: Batch, p: Pose, y: number, w: number, color: number) {
  b.quad(
    pt(p, y - w * 0.5, -w * 0.5),
    pt(p, y - w * 0.5, w * 0.5),
    pt(p, y + w * 0.5, w * 0.5),
    pt(p, y + w * 0.5, -w * 0.5),
    color,
    4,
  )
}
function tower(b: Batch, p: Pose, w: number, h: number, d: number, near: boolean, tint: number) {
  const y = base(p),
    c = pick() > 0.5 ? 0x1e334b : 0x293758
  const box = (x: number, a: number, z: number, l: number, m: number, n: number, col: number, k = 0) =>
    b.box(pt(p, y + a, x, z), l, m, n, col, k, p.yaw)
  box(0, h * 0.5 - 1, 0, w, h + 2, d, c, 1)
  box(0, h, 0, w + 0.4, 0.75, d + 0.4, 0x1c2341)
  box(0, h + 1.6, 0, w * 0.62, 3, d * 0.61, 0x1d293f)
  if (h > 49) {
    box(0, h + 6, 0, 0.35, 12, 0.35, 0x556376)
    box(0, h + 12, 0, 0.65, 0.78, 0.65, 0xff1335, 2)
    if (pick() > 0.57) box(0, h - 0.6, 0, w + 0.5, 0.28, d + 0.5, tint, 2)
  }
  if (!near) return
  for (const signX of [-1, 1]) {
    box(signX * (w * 0.5 - 0.35), h / 2, 0, 0.83, h, d + 0.2, 0x293145)
    if (pick() > 0.51) box(signX * (w * 0.5 - 0.34), h * 0.55, -d * 0.5 - 0.12, 0.16, h * 0.84, 0.15, tint, 2)
  }
  box(0, 3, 0, w + 0.18, 6, d + 0.25, 0x223247)
  box(0, 5.12, -d / 2, w + 0.48, 0.54, 2.85, 0x222939)
  box(0, 5.07, -d / 2 - 1.5, w, 0.105, 0.14, tint, 2)
  for (let x = -w / 2 + 2.3; x < w / 2 - 1.2; x += 4.2) {
    box(x, 2.5, -d / 2 - 0.2, 3.86, 3.94, 0.11, pick() > 0.52 ? 0x0e2236 : 0x542819, 2)
    box(x, 2.5, -d / 2 - 0.26, 0.14, 4, 0.13, 0x131d26)
    box(x, 3.65, -d / 2 - 0.26, 4, 0.13, 0.13, 0x131d26)
  }
  sign(b, offset(p, 0, -d / 2 - 0.42), y + 7.4, Math.min(w - 1, 15), Math.floor(pick() * 15))
}
function service(b: Batch, p: Pose, shop: boolean) {
  const y = base(p)
  const box = (x: number, h: number, z: number, w: number, l: number, d: number, c: number, k = 0) =>
    b.box(pt(p, y + h, x, z), w, l, d, c, k, p.yaw)
  const col = shop ? 0xff3445 : 0x36bdff
  box(0, 0, -0.7, 23, 0.33, 26, 0x374964)
  box(0, 2.37, 7, 22, 4.66, 9, 0x374562)
  box(0, 4.66, 7, 22.3, 0.4, 9.4, col, 2)
  for (let i = -1; i <= 1; i++) {
    box(i * 6.6, 1.97, 2.42, 6, 3.62, 0.32, shop ? 0x283549 : 0x1b697b, shop ? 0 : 2)
    for (let j = 0; j < 6; j++) box(i * 6.6, 1.03 + j * 0.43, 2.245, 5.93, 0.057, 0.133, 0x162031)
    if (!shop) {
      box(i * 6.6, 2.63, -6, 0.56, 5.2, 0.56, 0x9aa4ae)
      for (const s of [-1, 1]) {
        box(i * 6.6 + s * 1.42, 1, -6, 1, 1.85, 0.57, 0x265989)
        box(i * 6.6 + s * 1.42, 1.37, -6.32, 0.73, 0.52, 0.1, 0x9deeff, 2)
      }
      box(i * 6.6, 4.84, -7, 4, 0.17, 0.59, 0x7ddfff, 2)
    }
  }
  if (!shop) {
    box(0, 5.11, -6, 21.5, 0.4, 9, 0x465673)
    box(0, 5.43, -6, 21.64, 0.27, 9.1, col, 2)
  }
  const z = shop ? 2.1 : -10.73
  sign(b, offset(p, 0, z), y + 5.68, 11, shop ? 5 : 13, 1.66)
  box(9, 4.31, -11, 0.24, 8.54, 0.24, 0x7e8a90)
  sign(b, { ...offset(p, 9, -11), yaw: p.yaw - Math.PI / 2 }, y + 8, 6, shop ? 5 : 4, 2)
}
export function buildCity(
  scene: Scene,
  city: ShaderMaterial,
  asphalt: ShaderMaterial,
  lights: ShaderMaterial,
  sky: ShaderMaterial,
) {
  pick = random(603)
  const terrain = new Batch(),
    horizon = new Batch(),
    floor = new Batch(),
    far = new Batch()
  horizon.box([0, 0, 0], 2200, 2200, 2200, 0)
  const dome = horizon.mesh('sky', scene, sky)
  dome.infiniteDistance = true
  const near: ReturnType<Batch['mesh']>[] = []
  for (let x = -300; x < 900; x += 16)
    for (let z = -600; z < 630; z += 16) {
      const f = (a: number, b: number): Point => [a, ground(a, b) - 0.66, b]
      terrain.quad(f(x, z), f(x + 16, z), f(x + 16, z + 16), f(x, z + 16), 0x152339)
    }
  for (let i = 0; i < 530; i++) {
    const p = { x: pick() * 1080 - 250, z: pick() * 1130 - 565, yaw: 0 }
    if (roads.some((r) => r.nearest(p).d < 52)) continue
    const tall = p.z > 30 || p.x < 150
    tower(far, p, 14 + pick() * 26, 11 + pick() * (tall ? 116 : 31), 21 + pick() * 19, false, tints[i % 4])
  }
  terrain.mesh('terrain', scene, city).freezeWorldMatrix()
  far.mesh('skyline', scene, city).freezeWorldMatrix()
  roads.forEach((road, ri) => {
    const width = road.halfWidth
    const n = Math.ceil(road.length / 2)
    for (let i = 0; i < n; i++) {
      const a = (road.length * i) / n,
        b = (road.length * (i + 1)) / n
      const p = road.at(a)
      const sample = (s: number, k: number) => {
        const x = k === 0 ? 0 : k === 3 ? edge(ri, s, 1) : k === -3 ? edge(ri, s, -1) : (width * k) / 3
        const q = road.at(s, x)
        return pt(q, base(q) + ri * 0.0025)
      }
      const k = crossing(p) ? 1 : crossing(p, 4) ? 2 : 0
      // Six transverse slices conform to the height field on banked hills.
      for (let band = -3; band < 3; band++) {
        const u = (width * band) / 3
        floor.quad(
          sample(a, band),
          sample(a, band + 1),
          sample(b, band + 1),
          sample(b, band),
          Math.round(width * 10) << 16,
          k,
          width / 3,
          b - a,
          u,
          a,
        )
      }
    }
    for (let chunk = 0; chunk < road.length; chunk += 128) {
      const geo = new Batch(),
        bloom = new Batch()
      for (const { a, b, side, start } of curbs[ri]) {
        if (start < chunk || start >= chunk + 128) continue
        const A = (x: number, h: number) => pt(a, base(a) + h, x * side),
          B = (x: number, h: number) => pt(b, base(b) + h, x * side)
        const sidewalk = areaOf(ri, start) === 2 ? 2.4 : 5.8
        if (!crossing(a, 2) && !crossing(b, 2))
          geo.quad(A(0, 0.12), A(sidewalk, 0.12), B(sidewalk, 0.12), B(0, 0.12), 0x374155)
        geo.quad(A(-0.05, -0.2), A(-0.05, 0.16), B(-0.05, 0.16), B(-0.05, -0.2), 0xa0abb7)
        if (ri < 5 && !facilityAt(ri, start, side)) {
          geo.beam(A(0.07, 0.53), B(0.07, 0.53), 0.13, 0x738397)
          if (start % 4 === 0) geo.box(A(0.13, 0.32), 0.16, 0.69, 0.16, 0x475268)
          if (start % 8 === 0)
            geo.box(A(-0.051, 0.52), 0.056, 0.15, 0.39, side === 1 ? 0xff5533 : 0xffda66, 2, a.yaw)
        }
      }
      for (let i = chunk; i < Math.min(road.length, chunk + 128); i += 4) {
        const p = road.at(i),
          area = areaOf(ri, i),
          tint = tints[area]
        const atJunction = crossing(p, 4)
        for (const side of [-1, 1]) {
          const location = (x: number, y: number, z = 0) => pt(p, base(p) + y, side * (x + width - 10.5), z)
          if (atJunction) {
            const a = road.at(i, width * side)
            if (!crossing(a, 10)) geo.box(pt(a, base(a) + 0.135), 0.14, 0.24, 0.36, 0x80838e, 0, p.yaw)
          }
          if (i % 32 === 0 && !atJunction && !facilityAt(ri, i, side)) {
            geo.box(location(11, 4.45), 0.17, 9, 0.17, 0x4e6278, 0, p.yaw)
            geo.beam(location(11, 8.58), location(8.7, 9.47), 0.14, 0x536278)
            geo.box(location(8.3, 9.46), 1.9, 0.19, 0.63, 0x555d6a, 0, p.yaw)
            geo.box(location(8.28, 9.33), 1.7, 0.16, 0.59, 0xffe6bd, 2, p.yaw)
            glow(bloom, offset(p, side * (width - 2.2)), base(p) + 9.27, 10, lampColor)
          }
          if (i % 24 === 0) {
            const q = offset(p, side * (width + 18.5))
            q.yaw += (side * Math.PI) / 2
            if (roads.some((r) => r !== road && r.nearest(q).d < 30)) continue
            const stop = facilityAt(ri, i, side, 0.1)
            if (stop) {
              service(geo, facilityModel(ri, i, side), stop.shop)
            } else if (area === 2 && i % 96 < 60) {
              for (let j = 0; j < 4; j++) {
                const center = offset(p, side * (15 + pick() * 7), j * 5)
                const y = base(center)
                geo.box(pt(center, y + 2.4), 0.45, 5, 0.45, 0x24192b)
                for (let h = 0; h < 4; h++)
                  geo.box(pt(center, y + 4 + h * 1.3), 5 - h, 3, 5 - h, 0x133a32, 0, p.yaw + h)
              }
            } else if (area === 3) {
              for (let j = 0; j < 4; j++)
                for (let u = 0; u < 2; u++) {
                  const center = offset(q, j * 4.5 - 7, -7)
                  const y = base(center) + 1.5 + u * 3.1
                  geo.box(pt(center, y), 4.4, 3, 12, pick() > 0.5 ? 0x964338 : 0x295581, 0, q.yaw)
                  for (let a = -2; a < 2; a += 0.7)
                    geo.box(pt(center, y, a, -6.03), 0.13, 2.8, 0.12, 0x606880, 0, q.yaw)
                }
              if (i % 72 === 0) {
                geo.box(pt(q, base(q) + 13), 2, 27, 2, 0xb55c2c)
                geo.box(pt(q, base(q) + 26), 2, 2, 44, 0xd97825, 0, p.yaw)
                geo.box(pt(q, base(q) + 27), 0.6, 0.6, 0.6, 0xff152a, 2)
              }
            } else
              tower(geo, q, 19 + pick() * 4, area === 0 ? 32 + pick() * 83 : 12 + pick() * 25, 24, true, tint)
          }
          const curve = angleDifference(road.at(i + 14).yaw, p.yaw)
          if (
            !atJunction &&
            i % 12 === 0 &&
            !facilityAt(ri, i, side) &&
            Math.abs(curve) > 0.112 &&
            side * curve < 0
          ) {
            const q = offset(p, side * (width + 0.38))
            q.yaw += side * 0.5
            geo.box(location(10.88, 1.6), 0.1, 2.5, 0.1, 0x567684)
            sign(geo, q, base(p) + 2.18, 3.85, curve > 0 ? 2 : 3, 1.59)
          }
        }
        if (!ri && i >= 1640 && i < 1792) {
          for (const side of [-1, 1]) {
            const hi = offset(p, side * 11.91)
            geo.box(pt(hi, base(hi) + 1.21), 0.25, 0.17, 5.15, 0x2bcada, 2, p.yaw)
            if (i === 1680 || i === 1752) {
              geo.beam(pt(hi, base(hi) - 1), pt(hi, base(hi) + 28), 1.34, 0x63758b)
              geo.beam(pt(hi, base(hi) + 28), pt(p, base(hi) + 28, -11.91 * side), 1.21, 0x435d78)
              geo.box(pt(hi, base(hi) + 29.4), 0.53, 0.55, 0.58, 0xff1236, 2)
              for (const dir of [-1, 1])
                for (let n = 0; n < 5; n++) {
                  const foot = road.at(i + (9 + n * 6) * dir, side * 12.13)
                  geo.beam(
                    pt(hi, base(hi) + 26 - n * 2),
                    pt(foot, base(foot) + 0.6),
                    0.121,
                    n % 2 === 0 ? 0x24acbb : 0x96bfda,
                    n % 2 === 0 ? 2 : 0,
                  )
                }
            }
          }
        }
        if (!ri && i >= 700 && i <= 828) {
          geo.box(pt(p, base(p) + 7.55), 32, 0.92, 5.4, 0x202338, 0, p.yaw)
          for (const direction of [-1, 1]) {
            if (!atJunction) geo.box(pt(p, base(p) + 4, direction * 11.4), 1.5, 8, 5, 0x2b3348, 0, p.yaw)
            if (i % 8 === 0) geo.box(pt(p, base(p) + 7, direction * 6), 4, 0.14, 0.59, 0xffaa51, 2, p.yaw)
          }
        }
        if (!ri && [40, 336, 940, 1440, 1940].includes(i)) {
          for (const side of [-1, 1]) geo.box(pt(p, base(p) + 4, side * 13), 2.35, 8, 8.2, 0x3b4259, 0, p.yaw)
          geo.box(pt(p, base(p) + 8.68), 105, 1.76, 11, 0x323447, 0, p.yaw)
          geo.box(pt(p, base(p) + 9.6), 104, 0.29, 11.3, tint, 2, p.yaw)
          sign(geo, offset(p, 0, -5.55), base(p) + 8.1, 13, i === 40 ? 0 : 7)
        }
      }
      if (geo.idx.length) near.push(geo.mesh('block', scene, city))
      if (bloom.idx.length) near.push(bloom.mesh('halos', scene, lights))
    }
  })
  floor.mesh('tarmac', scene, asphalt).freezeWorldMatrix()
  near.forEach((m) => m.freezeWorldMatrix())
  return (p: Pose, range: number) => {
    for (const m of near) {
      const q = m.getBoundingInfo().boundingSphere.centerWorld
      m.setEnabled((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < range * range)
    }
  }
}
function angleDifference(a: number, b: number) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b))
}
export function addLights(mat: ShaderMaterial) {
  mat.alphaMode = Constants.ALPHA_ADD
  mat.disableDepthWrite = true
}
