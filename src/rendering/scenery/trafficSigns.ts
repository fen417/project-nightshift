import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import type { Scene } from '@babylonjs/core/scene'
import type { SignFace } from '../../../shared/roadside'
import { chevron } from '../../../shared/chevron'
import { sign } from '../cityAtlas'
import { random, roadNames, roadRoles } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'

// A 5 by 4 icon sheet above the street labels, with mip gutters. The round and triangular faces are cut
// from the actual sheet metal, so they also work in the opaque mirror pass.
const limits = [40, 50, 60, 70, 80, 90, 100, 110, 130]
const icons: SignFace[] = [
  'crossing',
  'tunnel',
  'parking',
  'repair',
  'lights',
  'left',
  'right',
  'fuel',
  'windingLeft',
  'windingRight',
]
const white = '#f3f7f0',
  red = '#e51120',
  blue = '#0958ce',
  black = '#10131b'
type Pen = CanvasRenderingContext2D
function paint(g: Pen, id: number) {
  const face = icons[id]
  const rect = (x: number, y: number, w: number, h: number, c: string | CanvasGradient, r = 0) => {
    g.beginPath()
    if (r) g.roundRect(x, y, w, h, r)
    else g.rect(x, y, w, h)
    g.fillStyle = c
    g.fill()
  }
  const disc = (x: number, y: number, r: number, c: string) => {
    g.beginPath()
    g.arc(x, y, r, 0, 2 * Math.PI)
    g.fillStyle = c
    g.fill()
  }
  function polygon(c: string, ...points: number[]) {
    g.beginPath()
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
    g.closePath()
    g.fillStyle = c
    g.fill()
  }
  const text = (str: string, h: number, w: number, c: string) => {
    g.font = 'bold ' + h + 'px Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'alphabetic'
    g.fillStyle = c
    g.fillText(str, 0, h * 0.351, w)
  }
  rect(-128, -128, 256, 256, white)
  if (id >= icons.length) {
    disc(0, 0, 112, red)
    disc(0, 0, 93, white)
    text(String(limits[id - icons.length]), 132, 157, black)
  } else if (face === 'crossing') {
    rect(-128, -128, 256, 256, '#d5f53a')
    rect(-103, -103, 206, 206, black, 9)
    rect(-101, -101, 202, 202, white, 8)
    rect(-96, -96, 192, 192, blue, 6)
    polygon(white, 0, -83, 86, 71, -86, 71)
    for (let x = -2; x <= 2; x++)
      polygon(black, x * 25 - 7, 48, x * 25 + 7, 48, x * 28 + 9, 62, x * 28 - 9, 62)
    // The silhouette is mirrored on the opposite verge.
    disc(-6, -33, 9, black)
    polygon(
      black,
      -5,
      -22,
      9,
      -21,
      25,
      -7,
      24,
      10,
      18,
      10,
      17,
      -3,
      9,
      -8,
      7,
      6,
      23,
      39,
      14,
      43,
      -3,
      16,
      -14,
      26,
      -26,
      44,
      -35,
      40,
      -22,
      18,
      -10,
      6,
      -5,
      -10,
      -16,
      3,
      -33,
      6,
      -34,
      -1,
      -20,
      -6,
    )
  } else if (face === 'fuel') {
    rect(-111, -111, 222, 222, blue, 10)
    rect(-85, -89, 170, 170, white, 3)
    rect(-49, -60, 66, 114, black, 6)
    rect(-39, -47, 46, 36, white, 3)
    rect(-58, 48, 84, 12, black, 3)
    g.strokeStyle = black
    g.lineWidth = 10
    g.beginPath()
    g.moveTo(11, 0)
    g.bezierCurveTo(60, -3, 14, 48, 47, 48)
    g.bezierCurveTo(68, 48, 56, 1, 54, -26)
    g.lineTo(31, -51)
    g.stroke()
    polygon(black, 47, -39, 59, -27, 57, -13, 43, -19)
  } else if (face === 'parking' || face === 'repair') {
    rect(-111, -111, 222, 222, blue, 10)
    if (face === 'parking') text('P', 187, 153, white)
    else {
      rect(-85, -89, 170, 170, white, 3)
      g.save()
      g.rotate(0.74)
      rect(-11, -44, 22, 114, black, 10)
      disc(0, 49, 4, white)
      disc(0, -36, 26, black)
      polygon(white, -13, -73, 13, -73, 13, -34, 0, -27, -13, -34)
      g.restore()
    }
  } else {
    // Plate coordinates are normalised to a square, its mesh restores
    // the equilateral aspect ratio and the rounded corners.
    rect(-128, -128, 256, 256, red)
    polygon(white, 0, -75, 86, 93, -86, 93)
    if (face === 'lights') {
      rect(-17, -26, 34, 104, black, 10)
      for (let i = 0; i < 3; i++) disc(0, -7 + 33 * i, 12, [red, '#ffbf07', '#12bb56'][i])
    } else if (face === 'tunnel') {
      disc(0, 31, 32, black)
      rect(-32, 31, 64, 45, black)
      polygon(white, -24, 76, -14, 62, 14, 62, 24, 76)
      polygon(black, -18, 76, -9, 62, 9, 62, 18, 76)
    } else {
      g.save()
      if (face === 'left' || face === 'windingLeft') g.scale(-1, 1)
      g.lineWidth = 17
      g.lineJoin = 'round'
      g.strokeStyle = black
      g.beginPath()
      if (face === 'windingLeft' || face === 'windingRight') {
        g.lineWidth = 13
        g.moveTo(-24, 76)
        g.lineTo(-24, 64)
        g.bezierCurveTo(-24, 42, 25, 57, 25, 35)
        g.bezierCurveTo(25, 19, -8, 26, -8, 6)
        g.lineTo(-8, 0)
        g.stroke()
        polygon(black, -22, 1, -8, -21, 6, 1)
      } else {
        g.moveTo(-31, 76)
        g.lineTo(-31, 54)
        g.bezierCurveTo(-31, 24, -23, 12, 2, 12)
        g.stroke()
        polygon(black, -2, -11, 29, 11, -2, 35)
      }
      g.restore()
    }
  }
  // Glass bead texture with a very light screened pattern and dirt along
  // the lower edge. The shader handles the directional retroreflection.
  const rng = random(9101 + id)
  for (let y = -118; y < 118; y += 3)
    for (let x = -118; x < 118; x += 3) {
      g.fillStyle = rng() > 0.52 ? 'rgba(9,13,23,.09)' : 'rgba(226,248,248,.08)'
      g.fillRect(x + (y % 2), y, 1.5, 1.5)
    }
  const shade = g.createLinearGradient(0, -111, 0, 116)
  shade.addColorStop(0, 'rgba(246,253,255,.10)')
  shade.addColorStop(0.56, 'rgba(255,255,255,0)')
  shade.addColorStop(1, 'rgba(47,26,15,.14)')
  rect(-118, -118, 236, 236, shade)
}
// Put arrows at both ends of a label. The visible UV window includes
// only the required end, so the lettering itself is never mirrored.
function destination(g: Pen, id: number) {
  const c = roadRoles[id] === 'express' ? '#047556' : '#084899'
  g.fillStyle = c
  g.fillRect(-128, -36, 256, 72)
  for (const side of [-1, 1]) {
    g.save()
    g.scale(side, 1)
    g.beginPath()
    g.moveTo(120, 0)
    for (const [x, y] of [
      [105, -16],
      [99, -10],
      [105, -4],
      [86, -4],
      [86, 4],
      [105, 4],
      [99, 10],
      [105, 16],
    ])
      g.lineTo(x, y)
    g.fillStyle = white
    g.fill()
    g.restore()
  }
  g.fillStyle = white
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const name = roadNames[id].toUpperCase()
  const parts = name.split(' ')
  g.font = 'bold 23px Arial, sans-serif'
  if (g.measureText(name).width > 171 && parts.length > 1) {
    let k = 1
    for (let i = 2; i < parts.length; i++)
      if (
        Math.abs(name.length / 2 - parts.slice(0, i).join(' ').length) <
        Math.abs(name.length / 2 - parts.slice(0, k).join(' ').length)
      )
        k = i
    g.fillText(parts.slice(0, k).join(' '), 0, -11, 158)
    g.fillText(parts.slice(k).join(' '), 0, 12, 158)
  } else g.fillText(name, 0, 1, 159)
  g.lineWidth = 2.2
  g.strokeStyle = white
  g.beginPath()
  for (const y of [-29, 29]) {
    g.moveTo(-128, y)
    g.lineTo(128, y)
  }
  g.stroke()
}
const labelHeight = Math.min(72, Math.floor(1024 / Math.ceil(roadNames.length / 4)))
const labelY = (index: number) => 1024 + ((index >> 2) + 0.5) * labelHeight
export function signAtlas(scene: Scene) {
  const t = new DynamicTexture('Traffic signs', { width: 1024, height: 2048 }, scene, true)
  t.anisotropicFilteringLevel = 4
  const g = t.getContext() as Pen
  for (let i = 0; i < icons.length + limits.length; i++) {
    g.save()
    g.scale(0.8, 1)
    g.translate(128 + 256 * (i % 5), 128 + 256 * Math.floor(i / 5))
    paint(g, i)
    g.restore()
  }
  for (let i = 0; i < roadNames.length; i++) {
    g.save()
    g.translate(128 + 256 * (i % 4), labelY(i))
    g.scale(1, labelHeight / 72)
    destination(g, i)
    g.restore()
  }
  t.update()
  return t
}

type XY = [number, number]
function outline(face: SignFace): XY[] {
  if (face === 'limit')
    return Array.from({ length: 40 }, (_, i) => [Math.cos((i * Math.PI) / 20), Math.sin((i * Math.PI) / 20)])
  const rect = ['crossing', 'repair', 'fuel', 'parking', 'direction'].includes(face)
  const corners: XY[] = rect
    ? [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
    : [
        [-1, -1],
        [1, -1],
        [0, 1],
      ]
  const arc: XY[] = []
  for (let i = 0; i < corners.length; i++) {
    const [x, y] = corners[i],
      a = corners[(i + corners.length - 1) % corners.length],
      b = corners[(i + 1) % corners.length]
    for (let j = 0; j <= 4; j++) {
      const t = j / 4,
        u = 0.064 * (1 - t) ** 2,
        v = 0.064 * t * t
      arc.push([x + (a[0] - x) * u + (b[0] - x) * v, y + (a[1] - y) * u + (b[1] - y) * v])
    }
  }
  return arc
}

export function trafficSign(
  face: SignFace,
  speed: number,
  mirror: boolean,
  overhead: boolean,
  exit?: number,
  arrow = 1,
) {
  const b = new Batch()
  if (face === 'chevron') {
    const { post, foot, halfWidth, halfDepth, bottom, top } = chevron
    const mid = (bottom + top) / 2
    for (const x of [-post, post]) {
      b.box([x, bottom / 2, 0], 0.09, bottom, 0.1, 0x697689, 88)
      b.box([x, 0.132, 0], 2 * foot, 0.264, 2 * foot, 0x505866, 88)
    }
    b.box([0, mid, 0], 2 * halfWidth, top - bottom, 2 * halfDepth, 0x80878d, 88)
    for (const side of [-1, 1]) {
      const pose = { x: 0, z: side * (halfDepth + 0.015), yaw: side < 0 ? 0 : Math.PI }
      sign(b, pose, mid, 2.34, mirror === (side < 0) ? 3 : 2, 1.02)
    }
    return b
  }
  const id = face === 'limit' ? limits.indexOf(speed) + icons.length : icons.indexOf(face)
  const guide = face === 'direction' && exit !== undefined
  if (!guide && (id < 0 || (face === 'limit' && id < icons.length)))
    throw Error('Unsupported traffic sign ' + face + ' ' + speed)
  const square = face === 'crossing' || face === 'parking' || face === 'repair' || face === 'fuel'
  const width = guide ? 1.36 : face === 'crossing' ? 0.558 : face === 'limit' ? 0.499 : square ? 0.482 : 0.61
  const height = guide ? 0.404 : face === 'limit' || square ? width : width * 0.886
  const mid = overhead ? -0.84 : 2.68,
    back = face === 'crossing'
  const zinc = 0xaab7c1,
    steel = 0x667480
  const plate = outline(face)
  // No transparent quad, no overlapping front/rear faces. One UV-mapped
  // fan terminates each lip of a closed rolled edge.
  const sheet = (sign: number, painted: boolean) => {
    const z = sign < 0 ? -0.115 : back ? 0.115 : -0.067
    const point = ([x, y]: XY, k = 1, dz = 0): Point => [x * width * k, mid + y * height * k, z + sign * dz]
    const zero: XY = [0, 0]
    for (const [i, a] of plate.entries()) {
      const e = plate[(i + 1) % plate.length]
      b.quad(point(a), point(e), point(e, 1.017, -0.009), point(a, 1.017, -0.009), zinc, 88)
      b.quad(
        point(a, 1.017, -0.009),
        point(e, 1.017, -0.009),
        point(e, 1.017, back ? -0.115 : -0.024),
        point(a, 1.017, back ? -0.115 : -0.024),
        steel,
        88,
      )
      b.quad(
        point(a),
        point(e),
        point(zero),
        point(zero),
        painted ? 0xffffff : 0x91a1ae,
        painted ? 16.375 : 88,
      )
      if (!painted) continue
      const flip = (sign > 0 ? -1 : 1) * (mirror ? -1 : 1)
      let j = b.uv.length - 8
      for (const [x, y] of [a, e, zero, zero]) {
        const u = guide
          ? (exit % 4) * 256 + 128 + arrow * 20 + x * 104
          : 0.8 * ((id % 5) * 256 + 128 + flip * x * 116)
        const v = guide ? labelY(exit) - y * 32 * labelHeight / 72 : Math.floor(id / 5) * 256 + 128 - y * 116
        b.uv[j++] = u / 1024
        b.uv[j++] = 1 - v / 2048
      }
    }
  }
  sheet(-1, true)
  sheet(1, back)
  if (overhead) {
    if (!back) {
      for (const y of [-1.05, -0.63]) {
        b.box([0, y, 0.057], 0.118, 0.071, 0.245, zinc, 88)
        b.box([0, y, -0.043], 0.82, 0.049, 0.048, steel, 88)
      }
      return b
    }
    for (const x of [-0.31, 0.31]) {
      b.box([x, -0.14, 0], 0.048, 0.36, 0.058, steel, 88)
      b.box([x, 0, 0], 0.1, 0.18, 0.17, zinc, 88)
    }
    return b
  }
  const pole = (lo: number, hi: number, r: number, c: number) => {
    const at = (j: number, h: number): Point => [
      Math.sin((j * Math.PI) / 5) * r,
      h,
      Math.cos((j * Math.PI) / 5) * r,
    ]
    for (let i = 0; i < 10; i++) {
      b.quad(at(i, lo), at(i + 1, lo), at(i + 1, hi), at(i, hi), c, 88)
      if (r > 0.062) b.quad(at(i, hi), at(i + 1, hi), [0, hi, 0], [0, hi, 0], c, 88)
    }
  }
  b.box([0, 0.027, 0], 0.275, 0.054, 0.275, 0x414953, 88)
  for (const x of [-0.094, 0.094])
    for (const z of [-0.094, 0.094]) b.box([x, 0.062, z], 0.029, 0.025, 0.029, zinc, 88)
  pole(0.045, 0.32, 0.087, 0x3e4751)
  pole(0.32, 0.357, 0.096, zinc)
  pole(0.354, mid + 0.29, 0.055, 0x97a7b5)
  pole(0.44, 0.568, 0.056, 0x36424c)
  pole(0.59, 0.684, 0.056, 0xd8dcd1)
  if (!back)
    for (const d of [-0.198, 0.155]) {
      const span = guide ? 2.43 : square ? 0.79 : face === 'limit' ? 0.736 : d < 0 ? 0.597 : 0.29
      b.box([0, mid + d, -0.052], span, 0.053, 0.03, steel, 88)
      b.box([0, mid + d, 0], 0.139, 0.061, 0.144, 0x788795, 88)
      for (const x of [-0.09, 0.09]) b.box([x, mid + d, -0.026], 0.024, 0.026, 0.037, 0x323d49, 88)
    }
  return b
}
