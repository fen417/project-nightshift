import type { Scene } from '@babylonjs/core/scene'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'

import {
  atlasWidth,
  atlasHeight,
  extraColumns,
  extraCellHeight,
  stickerUvRect,
} from '../../shared/stickerAtlas'
import { plateText } from '../../shared/catalog'

// Pack four registration numbers into the strip already reserved for one
// plate. Traffic shares a factory slot. No extra sampler or per-car texture.
export function plates(tex: DynamicTexture, values: string[]) {
  const g = tex.getContext() as CanvasRenderingContext2D
  for (let slot = 0; slot < 4; slot++) {
    const value = plateText(values[slot])
    g.save()
    g.translate((slot % 2) * (atlasWidth / 2), Math.floor(slot / 2) * 128)
    g.scale(atlasWidth / 2048, 0.5)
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
  const tex = new DynamicTexture(
    'Liora numbers and liveries',
    { width: atlasWidth, height: atlasHeight },
    scene,
    true,
  )
  const g = tex.getContext() as CanvasRenderingContext2D
  tex.hasAlpha = true
  tex.anisotropicFilteringLevel = 4
  g.clearRect(0, 0, atlasWidth, atlasHeight)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  plates(tex, [])
  paintStickers(g)
  tex.update()
  return tex
}

function paintStickers(g: CanvasRenderingContext2D) {
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.save()
  g.scale(atlasWidth / 1024, 1)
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
  g.restore()
  extraDecals(g)
}

// The menu gets the same artwork as the actual vehicle, even when the 3D view
// has not been instantiated. One cached small PNG per requested decal.
const thumbnails = new Map<number, string>()
export function stickerThumbnail(id: number): string | undefined {
  const rect = stickerUvRect(id)
  if (!rect || typeof document === 'undefined') return undefined
  if (!thumbnails.size) {
    const source = document.createElement('canvas')
    source.width = atlasWidth
    source.height = atlasHeight
    const g = source.getContext('2d')
    if (!g) return undefined
    paintStickers(g)
    const thumb = document.createElement('canvas')
    thumb.width = 224
    thumb.height = 70
    const out = thumb.getContext('2d')
    if (!out) return undefined
    for (let i = 1; ; i++) {
      const r = stickerUvRect(i)
      if (!r) break
      const [x, y, w, h] = r
      out.clearRect(0, 0, thumb.width, thumb.height)
      out.drawImage(
        source,
        x * atlasWidth,
        (1 - y - h) * atlasHeight,
        w * atlasWidth,
        h * atlasHeight,
        0,
        0,
        thumb.width,
        thumb.height,
      )
      thumbnails.set(i, thumb.toDataURL('image/png'))
    }
  }
  return thumbnails.get(id)
}

// Append-only original club and sponsor graphics. Legacy plate/art UVs stay
// intact; four columns × nine rows fit 36 lower atlas cells of 512×112 px.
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
  { title: 'KAIDO', sub: 'K A I D O  /  W O R K S', color: '#ff786a', symbol: 'torii', layout: 3 },
  { title: 'KITSUNE', sub: 'K I T S U N E  /  D R I F T', color: '#ffd291', symbol: 'fox', layout: 4 },
  { title: 'HOSHI', sub: 'H O S H I  /  R A C I N G', color: '#eeafea', symbol: 'star', layout: 3 },
  { title: 'SHINKAI', sub: 'S H I N K A I  /  S P E E D', color: '#6ee1f0', symbol: 'wave', layout: 4 },
  { title: 'IRON APEX', sub: 'C I R C U I T  S P E C', color: '#deeaef', symbol: 'apex', layout: 5 },
  { title: '86', sub: 'DELTA  /  CLASS A', color: '#ffd467', symbol: 'delta', layout: 6 },
  { title: '03', sub: 'NIGHTLINE  /  CUP', color: '#fdf7ea', symbol: 'flag', layout: 6 },
  { title: 'COBALT', sub: 'M O T O R S P O R T', color: '#67aaff', symbol: 'piston', layout: 5 },
  { title: 'SIGNAL 404', sub: 'N O  C A R R I E R', color: '#c7ff79', symbol: 'signal', layout: 7 },
  { title: 'COPPER ROW', sub: 'F O U N D R Y  C L U B', color: '#e7a865', symbol: 'piston', layout: 4 },
  { title: 'RAIN CIRCUIT', sub: 'W E T  S P E C', color: '#8fbdff', symbol: 'rain', layout: 3 },
  { title: 'RIFT CUSTOMS', sub: 'F A B R I C A T I O N', color: '#d6beff', symbol: 'rift', layout: 5 },
  { title: 'ONYX', sub: 'P E R F O R M A N C E', color: '#becbd4', symbol: 'diamond', layout: 4 },
  { title: '24', sub: 'EAST DOCK  /  GT', color: '#ff904d', symbol: 'anchor', layout: 6 },
  { title: 'LUMEN', sub: 'D I V I S I O N  /  01', color: '#b5fff0', symbol: 'sun', layout: 3 },
  { title: 'STATIC SHOCK', sub: 'E L E C T R I C   W O R K S', color: '#e2fc60', symbol: 'bolt', layout: 7 },
  { title: 'PEAK ATTACK', sub: 'U P L A N D  R A C I N G', color: '#b3e0f3', symbol: 'mountain', layout: 5 },
  { title: 'AFTERLANE', sub: 'G R A N D  P R I X', color: '#f39cc8', symbol: 'apex', layout: 4 },
  { title: 'STREET SPEC', sub: 'S T A G E  0 3', color: '#ff917a', symbol: 'speed', layout: 7 },
  { title: '99', sub: 'PHANTOM  /  R-X', color: '#a3d8ff', symbol: 'ghost', layout: 6 },
  { title: '1С', sub: '', color: '#d31326', symbol: 'flag', layout: 8 },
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
    case 'torii':
      path([
        [-42, -26],
        [42, -26],
      ])
      path([
        [-34, -10],
        [34, -10],
      ])
      path([
        [-23, -24],
        [-29, 38],
      ])
      path([
        [23, -24],
        [29, 38],
      ])
      path([
        [0, -25],
        [0, -10],
      ])
      break
    case 'fox':
      path([
        [-40, -39],
        [-13, -23],
        [0, -28],
        [13, -23],
        [40, -39],
        [31, 12],
        [0, 41],
        [-31, 12],
        [-40, -39],
      ])
      path([
        [-27, -3],
        [-9, 8],
      ])
      path([
        [27, -3],
        [9, 8],
      ])
      path(
        [
          [-10, 22],
          [0, 31],
          [10, 22],
        ],
        true,
      )
      break
    case 'wave':
      for (let k = 0; k < 3; k++) {
        g.beginPath()
        g.moveTo(-41, 24 - k * 20)
        g.bezierCurveTo(-12, -22 - k * 20, 12, 42 - k * 20, 41, -4 - k * 20)
        g.stroke()
      }
      break
    case 'apex':
      path(
        [
          [-41, 35],
          [0, -39],
          [41, 35],
          [18, 35],
          [0, 1],
          [-18, 35],
        ],
        true,
      )
      g.fillRect(-14, 22, 28, 7)
      break
    case 'delta':
      path([
        [0, -42],
        [42, 35],
        [-42, 35],
        [0, -42],
      ])
      path([
        [0, -16],
        [17, 18],
        [-17, 18],
        [0, -16],
      ])
      break
    case 'piston':
      path([
        [-32, -34],
        [32, -34],
        [32, -6],
        [-32, -6],
        [-32, -34],
      ])
      path([
        [-9, -6],
        [-9, 16],
        [-17, 29],
        [0, 41],
        [17, 29],
        [9, 16],
        [9, -6],
      ])
      path([
        [-30, -22],
        [30, -22],
      ])
      break
    case 'signal':
      for (let k = 0; k < 4; k++) g.fillRect(-38 + k * 21, 35 - k * 19, 13, 7 + k * 19)
      break
    case 'rain':
      for (let k = 0; k < 3; k++)
        path(
          [
            [-33 + k * 28, -30],
            [-43 + k * 28, 2],
            [-36 + k * 28, 20],
            [-23 + k * 28, 20],
            [-15 + k * 28, 2],
            [-33 + k * 28, -30],
          ],
          true,
        )
      break
    case 'rift':
      path(
        [
          [-40, -31],
          [-9, -31],
          [17, 5],
          [-3, 21],
          [-40, 21],
        ],
        true,
      )
      path(
        [
          [40, 31],
          [9, 31],
          [-17, -5],
          [3, -21],
          [40, -21],
        ],
        true,
      )
      break
    case 'diamond':
      path([
        [0, -40],
        [40, -3],
        [0, 40],
        [-40, -3],
        [0, -40],
      ])
      path([
        [-40, -3],
        [40, -3],
      ])
      path([
        [-15, -3],
        [0, 40],
        [15, -3],
      ])
      break
    case 'sun':
      circle(0, 0, 24)
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6
        path([
          [31 * Math.cos(a), 31 * Math.sin(a)],
          [44 * Math.cos(a), 44 * Math.sin(a)],
        ])
      }
      break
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
    const w = atlasWidth / extraColumns,
      h = extraCellHeight
    g.translate((i % extraColumns) * w, atlasHeight / 2 + Math.floor(i / extraColumns) * h)
    g.scale(w / 512, h / 160)
    g.beginPath()
    g.rect(6, 6, 500, 148)
    g.clip()
    if (d.layout === 8) {
      // Bold red Cyrillic mark on a yellow transfer, with generous clear margins.
      g.fillStyle = '#ffdf28'
      g.fillRect(106, 13, 300, 134)
      g.fillStyle = d.color
      g.font = '900 134px "Exo 2 Variable", Arial, sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(d.title, 256, 85, 270)
      g.restore()
      return
    }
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
    } else if (d.layout === 2) {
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
    if (d.layout === 3) {
      // Compact Japanese-style tuning label with a split accent rail.
      g.fillStyle = '#10141ee8'
      g.fillRect(17, 27, 478, 106)
      g.fillStyle = d.color
      g.fillRect(17, 27, 94, 5)
      g.fillRect(17, 128, 94, 5)
      g.fillRect(118, 31, 4, 96)
      g.fillRect(468, 35, 16, 90)
    } else if (d.layout === 4) {
      // Open cut-out mark: a dark keyline around the logotype is enough.
      g.fillStyle = '#111821cc'
      g.beginPath()
      g.moveTo(14, 39)
      g.lineTo(94, 16)
      g.lineTo(111, 41)
      g.lineTo(96, 139)
      g.lineTo(15, 110)
      g.closePath()
      g.fill()
      g.fillStyle = d.color
      g.fillRect(119, 116, 348, 3)
    } else if (d.layout === 5) {
      // Racing homologation badge with alloy-foil bar.
      const foil = g.createLinearGradient(0, 0, 0, 150)
      foil.addColorStop(0, '#121c28')
      foil.addColorStop(0.37, '#354350')
      foil.addColorStop(0.41, '#0f1521')
      foil.addColorStop(1, '#26323d')
      g.fillStyle = foil
      g.beginPath()
      g.moveTo(23, 27)
      g.lineTo(503, 27)
      g.lineTo(484, 134)
      g.lineTo(8, 134)
      g.closePath()
      g.fill()
      g.fillStyle = d.color
      g.fillRect(17, 132, 470, 6)
      g.fillRect(112, 36, 365, 3)
    } else if (d.layout === 6) {
      // Tall competition number with race class strip. No unreadable tiny text.
      g.fillStyle = '#f1f1e8'
      g.fillRect(16, 14, 480, 132)
      g.fillStyle = '#142031'
      g.fillRect(16, 14, 110, 132)
      g.fillRect(126, 112, 370, 34)
      g.fillStyle = d.color
      g.fillRect(126, 14, 370, 11)
    } else if (d.layout === 7) {
      // Slashed typographic transfer instead of another boxy sponsor plaque.
      g.fillStyle = '#0a1119'
      g.beginPath()
      g.moveTo(12, 44)
      g.lineTo(499, 20)
      g.lineTo(474, 116)
      g.lineTo(31, 138)
      g.closePath()
      g.fill()
      g.fillStyle = d.color
      for (let j = 0; j < 3; j++) {
        g.beginPath()
        g.moveTo(460 + j * 12, 30)
        g.lineTo(467 + j * 12, 30)
        g.lineTo(442 + j * 12, 116)
        g.lineTo(435 + j * 12, 116)
        g.closePath()
        g.fill()
      }
    }
    g.save()
    g.translate(67, 78)
    emblem(g, d.symbol, d.color)
    g.restore()
    g.save()
    g.translate(d.layout === 7 ? 279 : d.layout === 3 ? 291 : 307, 72)
    g.transform(1, 0, -0.14, 1, 0, 0)
    g.font = '900 56px "Exo 2 Variable",Arial'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#f7f9fd'
    if (d.layout === 4) {
      g.strokeStyle = '#101821'
      g.lineWidth = 8
      g.strokeText(d.title, 0, -6, 350)
    }
    if (d.layout === 6) {
      g.fillStyle = '#101a29'
      g.font = '900 102px "Exo 2 Variable",Arial'
    }
    g.fillText(d.title, 0, d.layout === 6 ? -14 : -6, d.layout === 7 ? 275 : d.layout === 3 ? 306 : 347)
    g.fillStyle = d.color
    g.font = 'bold 19px "IBM Plex Mono",monospace'
    if (d.layout === 4) {
      g.strokeStyle = '#121821'
      g.lineWidth = 5
      g.strokeText(d.sub, 0, 33, 345)
    }
    g.fillText(d.sub, 0, d.layout === 6 ? 57 : 33, d.layout === 7 ? 275 : d.layout === 3 ? 306 : 345)
    g.restore()
    g.restore()
  })
}
