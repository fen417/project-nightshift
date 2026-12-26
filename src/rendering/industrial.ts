import { loadingHall, tankAccess } from './scenery/depotFacades'
import type { Front } from './frontage'
import { Print } from './prints'
const iron = 0x273844,
  steel = 0x647882,
  brick = 0x7d4534
export function mill(a: Front, w: number, ri: number, style: number) {
  const h = 8.64
  loadingHall(a,w,Math.abs(Math.round(a.p.x*.44 + a.p.z*.21)))
  const shade = [0x645454, 0x665445, 0x424f59, 0x585f62][style]
  a.box(0, 3.4, 10.59, w, h + 1.8, 20.7, shade, 23)
  for (const s of [-1, 1]) {
    const x = s * w * 0.227
    a.panel(x, 3.01, 0.034, w * 0.39, 5.95, iron)
    if ((style === 1 && s > 0) || (style === 3 && s < 0)) {
      a.label(x, 2.6, -0.008, w * 0.358, 4.96, style === 1 ? 38 : 42, 8)
      a.box(x, 5.44, -0.11, w * 0.36, 1.11, 0.46, 0x66717a, 12)
      for (const d of [-1, 1]) {
        const pile = x + 2.24 * d
        for (let row = 0; row < (d < 0 ? 2 : 1); row++) {
          a.box(pile, 0.86 + row * 1.39, -0.87, 1.77, 1.22, 1.35, 0x85522c)
          a.box(pile, 0.25 + row * 1.39, -0.87, 1.83, 0.154, 1.45, 0x553b29)
          for (const i of [-0.56, 0.56]) a.panel(pile + i, 0.86 + row * 1.39, -1.553, 0.084, 1.21, steel)
        }
      }
    } else a.panel(x, 3, -0.008, w * 0.359, 5.74, 0x5f7378, 12)
    a.panel(x, 4.26, -0.024, w * 0.35, 0.67, 0x315064, 22)
    a.box(x, 6.4, -1.14, w * 0.42, 0.36, 3.28, steel)
    a.box(x, 6.13, -1.38, 3.91, 0.11, 0.35, 0xffc27a, 2)
    for (const d of [-1, 1]) {
      const post = x + d * w * 0.173
      a.box(post, 0.75, -1.48, 0.24, 1.54, 0.27, 0xee9532)
      for (const y of [0.54, 1.21]) a.box(post, y, -1.48, 0.25, 0.33, 0.276, iron)
    }
  }
  for (let j = 0; j < 3; j++) {
    const x = w * (j / 3 - 0.5),
      width = w / 3
    a.b.quad(
      a.at(x, h, 0.19),
      a.at(x + width, h, 0.19),
      a.at(x + width, h + 3.25, 0.19),
      a.at(x, h + 0.065, 0.19),
      brick,
      23,
      width,
      3.25,
    )
    a.b.quad(
      a.at(x, h, 0.16),
      a.at(x + width, h + 3.25, 0.16),
      a.at(x + width, h + 3.25, 20),
      a.at(x, h, 20),
      steel,
    )
    a.b.quad(
      a.at(x + width, h, 0.145),
      a.at(x + width, h, 20),
      a.at(x + width, h + 3.25, 20),
      a.at(x + width, h + 3.25, 0.145),
      0x29495a,
      22,
      20,
      3.25,
    )
    a.b.beam(a.at(x, h, 0.09), a.at(x + width, h + 3.25, 0.09), 0.14, steel)
  }
  a.box(0, 7.59, -0.34, 9.18, 1.94, 1.07, iron)
  a.label(
    0,
    7.59,
    -0.894,
    8.92,
    1.78,
    ri === 8 && style % 2 === 0 ? Print.Customs : [Print.Foundry, 34, 13, 35][style],
  )
  a.box(0, 0.037, -1.17, w, 0.294, 3.72, steel)
}

export function tankFarm(a: Front, index: number) {
  // All original opaque tank panels/frames, across every generated depot,
  // retain their base-0 classification. Only the remaster resolves metal.
  const steelStart=a.b.col.length
  const rust = 0x99513e,
    frost = 0x9ab2b9,
    orange = 0xe68a31
  for (const side of [-1, 1]) {
    const x = side * 5.18
    const height = 10.54 + ((index % 3) + (side === 1 ? 2 : 0)) * 1.99,
      radius = 4.47
    const station = (i: number, y: number, r = radius) =>
      a.at(x + r * Math.cos((i * Math.PI) / 8), y, 4.9 + r * Math.sin((i * Math.PI) / 8))
    const levels = [
      [-1, radius, iron],
      [0.83, radius, frost],
      [height - 3.37, radius, side > 0 ? orange : rust],
      [height - 2.56, radius, frost],
      [height - 0.39, radius, steel],
      [height, radius, steel],
      [height + 0.88, 0.86, iron],
    ]
    for (let j = 0; j < 16; j++) {
      const next = j + 1
      for (let k = 0; k < levels.length - 1; k++) {
        const [y, r, c] = levels[k],
          [t, d] = levels[k + 1]
        a.b.quad(station(j, y, r), station(next, y, r), station(next, t, d), station(j, t, d), c)
      }
      a.b.beam(station(j, height + 0.93), station(next, height + 0.93), 0.074, steel)
      if (j % 2 === 0) a.b.beam(station(j, height), station(j, height + 0.93), 0.069, steel)
    }
    tankAccess(a,x,height,index*2+(side>0?1:0))
    a.box(x, height + 1.04, 4.91, 1.76, 0.73, 1.76, iron)
    a.box(x, height + 1.65, 4.91, 0.22, 0.54, 0.22, 0xff3836, 2)
    a.label(x, height * 0.51, 0.345, 4.98, 1.42, 34, 16)
    a.box(x - 2.84, height * 0.51, -0.51, 0.261, height + 1.16, 0.26, orange)
    a.box(x - 2.84, height + 0.98, 1.51, 0.26, 0.26, 4.37, orange)
    a.box(x, 2.21, -0.61, 0.38, 4.57, 0.46, iron)
  }
  for (const y of [3.69, 4.35]) a.box(0, y, -1, 22.02, 0.414, 0.51, y < 4 ? rust : steel)
  a.box(0, 0.85, -1.56, 22.47, 1.8, 0.46, 0x515965)
  for (let i=steelStart+3;i<a.b.col.length;i+=4)if(a.b.col[i]===0)a.b.col[i]=.4375
}
export function lodge(a: Front, w: number) {
  const timber = 0x754432,
    fascia = 0xa56337,
    light = 0xffbe60
  const span = w * 0.452
  a.box(0, 1.09, 6.71, span * 2, 4.13, 12.71, 0x5d5864, 14)
  // Subtags preserve 0.40 shading on Low; only Ultra resolves timber grain and room depth.
  a.box(0, 4.68, 6.74, span * 2, 3.33, 12.68, timber, 12.375)
  for (const side of [-1, 1]) {
    const ridge = (x: number, y: number, z: number) => a.at(x * side, y, z)
    a.b.quad(
      ridge(0, 6.19, 0.23),
      ridge(span, 6.19, 0.23),
      ridge(span, 6.21, 0.23),
      ridge(0, 10.18, 0.23),
      timber,
      .3125,
    )
    a.b.quad(
      ridge(0, 10.19, -2.21),
      ridge(span + 1, 5.92, -2.21),
      ridge(span + 1, 5.92, 15),
      ridge(0, 10.19, 15),
      0x344456,
    )
    a.b.beam(ridge(0, 10.22, -2.23), ridge(span + 1, 5.91, -2.23), 0.224, fascia, .3125)
    a.b.beam(ridge(0, 9.9, -2.23), ridge(span + 1, 5.59, -2.23), 0.061, light, 2.375)
    a.b.beam(ridge(0, 9.95, -1.72), ridge(0, 6.11, -1.72), 0.168, fascia, .375)
    a.box(side * span * 0.888, 3.4, -1.38, 0.45, 6.65, 0.45, fascia, .375)
    for (let j = 0; j < 3; j++) {
      const x = side * (2.62 + j * 2.27)
      a.panel(x, 4.62, 0.16, 1.94, 2.06, iron)
      a.panel(x, 4.62, 0.11, 1.71, 1.85, j === 1 ? 0x694f46 : 0xe38542, j === 1 ? .25 : 2.25)
      a.panel(x, 4.62, 0.05, 0.13, 1.93, fascia)
    }
    a.label(side * (span * 0.51), 1.63, 0.26, span * 0.91, 2.51, 36 + (side === 1 ? 12 : 0), 8)
    a.tree(side * (span + 1.34), 0.38, 7.15, 0, a.p.yaw + 0.41)
  }
  a.box(0, 3.07, -0.81, w, 0.34, 2.95, fascia, .3125)
  a.box(0, 6.13, -1.68, span * 2, 0.39, 0.36, fascia, .3125)
  a.box(0, 6.36, -1.92, 7.27, 2.07, 0.41, iron)
  a.label(0, 6.36, -2.17, 7.12, 1.92, Print.Peak)
  // Deep timber porch, pierced braces, pendant lights and carved balusters.
  for(const side of [-1,1]){
    for(const h of [3.35,4.22])a.box(side*span*.448,h,-1.92,span*.894,.103,.14,fascia,.3125)
    for(let j=0;j<=16;j++){
      const x=side*(.12+span*.053*j)
      a.panel(x,3.798,-1.93,j%4?.071:.162,.823,fascia,.375)
    }
    for(const dx of [-1,1])a.b.beam(a.at(side*span*.888,4.94,-1.41),a.at(side*span*.888+dx,6,-1.41),.136,timber,.3125)
    for(const x of [1.4,5.66]){
      a.box(x*side,2.79,-1.36,.052,.41,.052,iron,88)
      a.box(x*side,2.53,-1.36,.35,.18,.35,iron,88)
      a.box(x*side,2.38,-1.36,.219,.14,.219,light,2)
    }
  }
  a.box(span * 0.43, 7.52, 3.63, 1.37, 6.37, 1.39, brick, 23)
  a.box(span * 0.43, 10.79, 3.63, 1.61, 0.37, 1.72, steel)
  a.box(0, -0.63, 4.01, w + 1.83, 1.43, 15.34, 0x455269, 14.375)
}
