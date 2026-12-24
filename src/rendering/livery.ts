import type { Scene } from '@babylonjs/core/scene'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'

import { plateText } from '../../shared/catalog'

// Pack four registration numbers into the strip already reserved for one
// plate. Traffic shares a factory slot. No extra sampler or per-car texture.
export function plates(tex: DynamicTexture, values: string[]) {
  const g = tex.getContext() as CanvasRenderingContext2D
  for (let slot = 0; slot < 4; slot++) {
    const value = plateText(values[slot])
    g.save()
    g.translate((slot % 2) * 512, Math.floor(slot / 2) * 128)
    g.scale(0.5, 0.5)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    // Stamped dark registration plate.
    g.fillStyle = '#090f18'
    g.fillRect(0, 0, 1024, 256)
    g.strokeStyle = '#95b6c6'
    g.lineWidth = 6
    g.strokeRect(16, 10, 992, 236)
    g.fillStyle = '#e0edf0'
    g.font = '600 172px "IBM Plex Mono",monospace'
    g.fillText(value || 'NS - 07', 512, 146, 792)
    g.font = '900 33px Arial'
    g.fillStyle = '#64e4de'
    g.fillText('L  I  O  R  A', 512, 40)
    for (let i = 0; i < 2; i++) {
      g.fillStyle = '#667884'
      g.beginPath()
      g.arc(i ? 960 : 64, 128, 14, 0, Math.PI * 2)
      g.fill()
    }

    g.restore()
  }
}
export function liveryAtlas(scene: Scene) {
  const tex = new DynamicTexture('Liora numbers and liveries', { width: 1024, height: 2048 }, scene, true)
  const g = tex.getContext() as CanvasRenderingContext2D
  tex.hasAlpha = true
  tex.anisotropicFilteringLevel = 4
  g.clearRect(0, 0, 1024, 2048)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  plates(tex, [])
  // Independent brand marks for the door cut vinyl.
  g.save()
  g.translate(512, 381)
  g.transform(1, 0, -0.21, 1, 0, 0)
  g.fillStyle = '#f6f8fb'
  g.shadowColor = '#020711'
  g.shadowBlur = 8
  g.font = '900 174px "Exo 2 Variable",Arial'
  g.fillText('NIGHTSHIFT', 0, -24, 904)
  g.fillStyle = '#2befcd'
  g.fillRect(-451, 55, 902, 12)
  g.font = 'bold 37px "IBM Plex Mono",monospace'
  g.fillText('L I O R A   / /   M O T O R   W O R K S', 0, 98, 914)
  g.restore()
  g.save()
  g.translate(512, 643)
  g.transform(1, 0, -0.183, 1, 0, 0)
  g.fillStyle = '#ecfffd'
  g.fillRect(-203, -121, 406, 237)
  g.fillStyle = '#0c111c'
  g.fillRect(-198, -119, 396, 49)
  g.fillStyle = '#ffffee'
  g.font = 'bold 33px Arial'
  g.fillText('L I O R A    C U P', 0, -95)
  g.fillStyle = '#12171b'
  g.font = '900 199px "Exo 2 Variable",Arial'
  g.fillText('07', 2, 15, 337)
  for (const s of [-1, 1]) {
    g.fillStyle = '#db2e24'
    g.fillRect(s * 225 - (s < 0 ? 217 : 0), -33, 217, 28)
    g.fillStyle = '#fff'
    g.fillRect(s * 225 - (s < 0 ? 124 : 0), 7, 124, 17)
  }
  g.restore()
  g.save()
  g.translate(512, 892)
  g.fillStyle = '#ee3f22'
  g.beginPath()
  g.arc(0, 0, 115, 0, Math.PI * 2)
  g.fill()
  for (let i = 0; i < 6; i++) g.clearRect(-134, i * 15 + 18, 271, i * 1.7 + 1)
  for (const s of [-1, 1]) {
    g.strokeStyle = '#f4ebe1'
    g.lineWidth = 8
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.moveTo(137 * s, 46 + i * 16)
      g.bezierCurveTo(324 * s, 46 + i * 16, 287 * s, -80 + i * 16, 472 * s, -69 + i * 16)
      g.stroke()
    }
  }
  g.restore()
  extraDecals(g)
  tex.update()
  return tex
}

// Twelve original club/sponsor graphics. Keep the legacy art and number
// plate regions pixel-for-pixel in the upper half; the lower half is a
// two-column grid (512 × 160 px) and all cars still share one livery sampler.
const decals = [
  { title: 'AFTER HOURS', sub: 'L I O R A  /  0 2 : 0 0', color: '#65f1d5', symbol: 'moon', layout: 0 },
  { title: 'REDLINE', sub: 'M O T O R S P O R T', color: '#ff5648', symbol: 'speed', layout: 1 },
  { title: 'LIORA DRIFT', sub: 'S I D E W A Y S  C L U B', color: '#ffbf52', symbol: 'drift', layout: 2 },
  { title: 'NEON CREW', sub: 'D O W N T O W N   0 7', color: '#d97dff', symbol: 'bolt', layout: 0 },
  { title: 'MIDNIGHT', sub: 'C I R C U I T   /   2 4 H', color: '#c2e9ff', symbol: 'flag', layout: 1 },
  { title: 'NIGHT RUN', sub: 'L I O R A   S T R E E T S', color: '#7fa3e0', symbol: 'wings', layout: 2 },
  { title: 'HARBOUR', sub: 'M O T O R   W O R K S', color: '#ffc879', symbol: 'anchor', layout: 0 },
  { title: 'GHOST RUN', sub: 'S I L E N T   S P E E D', color: '#cbdcf5', symbol: 'ghost', layout: 2 },
  { title: 'TOUGE CLUB', sub: 'U P L A N D   P A S S', color: '#f6b6a1', symbol: 'mountain', layout: 1 },
  { title: 'BOOST LAB', sub: 'P R E S S U R E   /   1 . 8', color: '#c2f56b', symbol: 'turbo', layout: 0 },
  {
    title: 'VEGA RACING',
    sub: 'F O U N D R Y   D I V I S I O N',
    color: '#ff875f',
    symbol: 'star',
    layout: 1,
  },
  { title: 'NOCTURNE', sub: 'A F T E R   D A R K', color: '#8fafff', symbol: 'orbit', layout: 2 },
] as const
export const extraDecalCount = decals.length

function emblem(g: CanvasRenderingContext2D, symbol: (typeof decals)[number]['symbol'], color: string) {
  g.lineWidth = 7
  g.strokeStyle = g.fillStyle = color
  g.lineCap = g.lineJoin = 'round'
  const path = (points: [number, number][], fill = false) => {
    g.beginPath()
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    if (fill) {
      g.closePath()
      g.fill()
    } else g.stroke()
  }
  const circle = (x: number, y: number, r: number) => {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.stroke()
  }
  switch (symbol) {
    case 'moon':
      g.beginPath()
      g.arc(-9, 0, 35, -1.2, 1.2, true)
      g.quadraticCurveTo(-2, 0, 4, -33)
      g.fill()
      path(
        [
          [23, -27],
          [27, -17],
          [39, -13],
          [27, -9],
          [23, 2],
          [19, -9],
          [8, -13],
          [19, -17],
        ],
        true,
      )
      break
    case 'speed':
      for (let i = 0; i < 3; i++)
        path(
          [
            [-39 + i * 23, 27],
            [-14 + i * 23, -27],
            [2 + i * 23, -27],
            [-23 + i * 23, 27],
          ],
          true,
        )
      break
    case 'drift':
      circle(-19, 6, 19)
      circle(25, 6, 19)
      path([
        [-44, -23],
        [-14, -23],
        [9, -12],
        [36, -12],
      ])
      path([
        [-39, 34],
        [-14, 34],
        [0, 22],
      ])
      break
    case 'bolt':
      path(
        [
          [0, -43],
          [-33, 6],
          [-2, 6],
          [-15, 43],
          [37, -14],
          [4, -14],
        ],
        true,
      )
      break
    case 'flag':
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) if ((x + y) % 2 === 0) g.fillRect(-37 + x * 18, -36 + y * 18, 18, 18)
      break
    case 'wings':
      path([
        [-45, -20],
        [-7, -5],
        [0, 17],
        [7, -5],
        [45, -20],
      ])
      path([
        [-36, 4],
        [-8, 16],
        [0, 31],
        [8, 16],
        [36, 4],
      ])
      break
    case 'anchor':
      circle(0, -29, 10)
      path([
        [0, -19],
        [0, 37],
      ])
      path([
        [-24, -4],
        [24, -4],
      ])
      path([
        [-37, 17],
        [-26, 34],
        [0, 41],
        [26, 34],
        [37, 17],
      ])
      break
    case 'ghost':
      path([
        [-31, 31],
        [-31, -7],
        [-21, -29],
        [0, -38],
        [21, -29],
        [31, -7],
        [31, 31],
        [15, 21],
        [0, 31],
        [-15, 21],
        [-31, 31],
      ])
      g.fillRect(-18, -8, 10, 10)
      g.fillRect(8, -8, 10, 10)
      break
    case 'mountain':
      path([
        [-43, 27],
        [-13, -32],
        [4, -6],
        [24, -26],
        [43, 27],
      ])
      path([
        [-20, -18],
        [-13, -12],
        [-6, -18],
      ])
      break
    case 'turbo':
      circle(0, 0, 36)
      circle(0, 0, 10)
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3
        path([
          [10 * Math.cos(a), 10 * Math.sin(a)],
          [29 * Math.cos(a + 0.55), 29 * Math.sin(a + 0.55)],
        ])
      }
      break
    case 'star':
      path(
        Array.from({ length: 10 }, (_, i) => {
          const a = -Math.PI / 2 + (i * Math.PI) / 5,
            r = i % 2 ? 17 : 40
          return [r * Math.cos(a), r * Math.sin(a)]
        }),
        true,
      )
      break
    case 'orbit':
      circle(0, 0, 27)
      g.beginPath()
      g.ellipse(0, 0, 44, 14, -0.6, 0, Math.PI * 2)
      g.stroke()
      g.beginPath()
      g.arc(34, -25, 7, 0, Math.PI * 2)
      g.fill()
      break
  }
}
function extraDecals(g: CanvasRenderingContext2D) {
  decals.forEach((d, i) => {
    g.save()
    g.translate((i % 2) * 512, 1024 + Math.floor(i / 2) * 160)
    g.beginPath()
    g.rect(6, 6, 500, 148)
    g.clip()
    // Transparent negative space and a subtle dark keyline stay readable over
    // both a white factory shell and saturated/custom paint.
    if (d.layout === 0) {
      g.fillStyle = '#0c1521'
      g.beginPath()
      g.moveTo(20, 17)
      g.lineTo(488, 17)
      g.lineTo(464, 137)
      g.lineTo(7, 137)
      g.closePath()
      g.fill()
      g.fillStyle = d.color
      g.fillRect(114, 116, 342, 5)
    } else if (d.layout === 1) {
      g.fillStyle = '#16202c'
      g.fillRect(9, 22, 494, 111)
      g.fillStyle = d.color
      g.fillRect(9, 22, 8, 111)
      g.fillRect(495, 22, 8, 111)
      g.fillRect(115, 28, 373, 3)
      g.fillRect(115, 128, 373, 3)
    } else {
      g.fillStyle = '#101823'
      g.beginPath()
      g.moveTo(18, 19)
      g.lineTo(503, 31)
      g.lineTo(482, 132)
      g.lineTo(32, 143)
      g.closePath()
      g.fill()
      g.fillStyle = d.color
      g.fillRect(116, 109, 355, 4)
      for (let j = 0; j < 3; j++) g.fillRect(18 + j * 12, 138, 8, 6)
    }
    g.save()
    g.translate(67, 78)
    emblem(g, d.symbol, d.color)
    g.restore()
    g.save()
    g.translate(307, 72)
    g.transform(1, 0, -0.14, 1, 0, 0)
    g.font = '900 56px "Exo 2 Variable",Arial'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#f7f9fd'
    g.fillText(d.title, 0, -6, 363)
    g.fillStyle = d.color
    g.font = 'bold 19px "IBM Plex Mono",monospace'
    g.fillText(d.sub, 0, 33, 357)
    g.restore()
    g.restore()
  })
}
