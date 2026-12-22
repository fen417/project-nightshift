// Each of these designs shares a 512 × 128 tile with a short shop name.
// Prints use the same mip chain, batching and colour treatment as other signs.
export enum Print {
  Astra = 56,
  Eclipse,
  Tide,
  Grand,
  Hotel,
  Botanic,
  Bazaar,
  Foundry,
  North,
  Park,
  Peak,
  Customs,
  Studio,
  Vinyl,
  Cinema,
  Noodles,
  Bakery,
  Marina,
  Lotus,
  Smelter,
  Aurora,
  Ferry,
  Copper,
  Glasshouse,
  Mirage,
  Telescope,
  Vector,
  Coke,
  Pier,
  Observatory,
  Airport,
  Mill,
}

export const shortTiles = [
  4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 30, 31, 32, 33, 34, 35, 16, 17, 18, 1, 19, 20, 21, 22, 23, 24, 25, 0,
  26, 28, 29,
]
export const upright = (id: number) =>
  [Print.Eclipse, Print.Tide, Print.Hotel, Print.Cinema, Print.Vinyl, Print.Noodles].includes(id)

export function paintPrint(g: CanvasRenderingContext2D, id: Print) {
  const vertical = upright(id)
  const w = vertical ? 128 : 256,
    h = vertical ? 256 : 128
  if (vertical) {
    g.translate(256, 0)
    g.rotate(Math.PI / 2)
  }
  const rect = (x: number, y: number, width: number, height: number, color: string) => {
    g.fillStyle = color
    g.fillRect(x, y, width, height)
  }
  const circle = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  const label = (
    name: string,
    y: number,
    size: number,
    color: string,
    face = 'Oswald',
    width = w - 18,
    x = w * 0.5,
  ) => {
    g.fillStyle = color
    g.font = '700 ' + size + 'px "' + face + '", Arial'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(name, x, y, width)
  }
  const polygon = (a: number[][], color: string) => {
    g.fillStyle = color
    g.beginPath()
    for (const [x, y] of a) g.lineTo(x, y)
    g.closePath()
    g.fill()
  }
  const glow = (x: number, y: number, tone: string, r: number) => {
    const glow = g.createRadialGradient(x, y, 0, x, y, r)
    glow.addColorStop(0, tone)
    glow.addColorStop(1, tone + '00')
    g.fillStyle = glow
    g.fillRect(0, 0, w, h)
  }
  const frame = (color: string, t = 3) => {
    g.strokeStyle = color
    g.lineWidth = t
    g.strokeRect(6, 6, w - 12, h - 12)
  }
  const night = '#091627',
    cream = '#ffe9b2',
    gold = '#ffbd61',
    coral = '#fb575b',
    mint = '#8fffe2'
  rect(0, 0, w, h, night)
  switch (id) {
    case Print.Pier:
      rect(0, 0, w, h, '#410f38')
      glow(130, 88, '#eb2658', 120)
      for (let j = 0; j < 3; j++) {
        rect(10, 10 + 5 * j, 236, 2, cream)
        rect(10, 117 - 5 * j, 236, 2, cream)
      }
      label('М И Р А Ж', 58, 47, cream, 'Georgia')
      label('М О Р С К О Й   К Л У Б', 91, 16, '#93fff5')
      break
    case Print.Observatory:
      rect(0, 0, w, h, '#062529')
      for (let r = 12; r <= 44; r += 8) {
        g.strokeStyle = mint
        g.lineWidth = 2
        g.beginPath()
        g.arc(60, 63, r, 0.06, 5.29)
        g.stroke()
      }
      circle(60, 63, 6, cream)
      label('РТ • 112', 54, 41, mint, 'Oswald', 125, 179)
      label('РАДИОГОРА', 90, 19, cream, 'Oswald', 126, 179)
      break
    case Print.Airport:
      rect(0, 0, w, h, '#0d1a38')
      for (let i = 0; i < 3; i++)
        polygon(
          [
            [13, 33 + i * 18],
            [42 + i * 9, 33 + i * 18],
            [61 + i * 9, 47 + i * 18],
            [23, 47 + i * 18],
          ],
          i === 0 ? cream : gold,
        )
      label('ВЕКТОР', 58, 43, cream, 'Oswald', 151, 167)
      label('ТЕРМИНАЛ   02', 93, 18, gold, 'Oswald', 151, 167)
      break
    case Print.Mill:
      rect(0, 0, w, h, '#331610')
      for (let j = 0; j < 9; j++)
        polygon(
          [
            [6 + j * 28, 9],
            [18 + j * 28, 9],
            [34 + j * 28, 23],
            [22 + j * 28, 23],
          ],
          gold,
        )
      label('КОКСОХИМ', 59, 45, cream)
      label('СТАН   •   04', 101, 24, gold)
      break
    case Print.Aurora:
      rect(0, 0, w, h, '#381033')
      glow(129, 67, '#ac3450', 128)
      for (let k = 0; k < 4; k++) rect(8, 14 + k * 4, 240, k % 2 ? 2 : 1, gold)
      label('А У Р А', 70, 62, cream, 'Georgia')
      label('Н А Б Е Р Е Ж Н А Я', 110, 16, gold)
      break
    case Print.Ferry:
      rect(0, 0, w, h, '#0b383b')
      polygon(
        [
          [14, 90],
          [67, 90],
          [57, 102],
          [22, 102],
        ],
        mint,
      )
      polygon(
        [
          [16, 85],
          [42, 18],
          [42, 85],
        ],
        cream,
      )
      polygon(
        [
          [46, 37],
          [65, 85],
          [46, 85],
        ],
        gold,
      )
      label('ПРИЧАЛ', 59, 39, cream, 'Oswald', 160, 155)
      label('Л И О Р А   •   0 6', 92, 17, mint, 'Oswald', 155, 155)
      rect(10, 109, 236, 3, mint)
      break
    case Print.Copper:
      rect(0, 0, w, h, '#502017')
      rect(7, 6, w - 14, h - 12, '#f9ab5e')
      rect(10, 9, w - 20, h - 18, '#611e11')
      label('МЕДНЫЙ', 52, 51, cream)
      label('Р  Я  Д', 97, 24, gold)
      break
    case Print.Glasshouse:
      rect(0, 0, w, h, '#162a2b')
      for (const x of [9, 247]) rect(x, 6, 1, 116, mint)
      for (const s of [-1, 1])
        polygon(
          [
            [128, 40],
            [128 + s * 27, 29],
            [128 + s * 38, 11],
            [128 + s * 16, 18],
          ],
          mint,
        )
      label('ОРАНЖЕРЕЯ', 75, 35, cream, 'Georgia')
      label('С А Д    1 9 3 1', 107, 17, mint)
      break
    case Print.Astra:
      rect(0, 0, w, h, '#4e1028')
      glow(128, 83, '#ae2531', 128)
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++) rect(s < 0 ? 10 : 174 + i * 9, 18 + i * 8, 72 - i * 9, 3, gold)
      polygon(
        [
          [128, 6],
          [133, 25],
          [166, 29],
          [133, 33],
          [128, 48],
          [123, 33],
          [90, 29],
          [123, 25],
        ],
        cream,
      )
      label('АСТРА', 80, 64, cream, 'Georgia')
      rect(10, 114, w - 20, 3, gold)
      break
    case Print.Tide:
    case Print.Eclipse: {
      const blue = id === Print.Tide
      const color = blue ? mint : '#ff7492'
      glow(56, 105, blue ? '#0874a8' : '#b32d57', 120)
      circle(64, 87, 48, color)
      if (blue) {
        circle(47, 76, 41, '#0c4469')
        polygon(
          [
            [0, 152],
            [27, 119],
            [36, 127],
            [87, 76],
            [128, 139],
            [128, 194],
            [0, 194],
          ],
          '#09223d',
        )
        polygon(
          [
            [44, 119],
            [87, 76],
            [76, 113],
            [68, 102],
          ],
          '#75d8f4',
        )
        for (let j = 0; j < 12; j++)
          rect(5 + ((j * 17) % 42), 146 + 3 * j, 24 + ((j * 37) % 63), 1, '#85eafd')
      } else {
        for (let j = 0; j < 5; j++) rect(0, 87 + 10 * j, w, 2 + j, '#ae2352')
        for (let i = 0; i < 13; i++)
          for (const s of [-1, 1]) {
            const y = 68 + ((i * 29) % 43) + i * 4
            const x = 64 + s * (64 - i * 4.5) - 6
            rect(x, y, 11, 166 - y, night)
            for (let j = y + 2; j < 148; j += 8) rect(x + 2, j, 3, 2, cream)
          }
        polygon(
          [
            [0, 172],
            [44, 143],
            [84, 143],
            [128, 172],
            [128, 205],
            [0, 205],
          ],
          night,
        )
        polygon(
          [
            [14, 179],
            [19, 158],
            [43, 143],
            [85, 143],
            [109, 158],
            [114, 179],
          ],
          '#fe6379',
        )
        polygon(
          [
            [14, 182],
            [19, 161],
            [43, 145],
            [85, 145],
            [109, 161],
            [114, 182],
          ],
          '#141028',
        )
        for (const x of [25, 77]) rect(x, 165, 26, 4, coral)
      }
      rect(0, 183, w, 73, night)
      label(blue ? 'ПРИЛИВ' : 'ЗАТМЕНИЕ', 207, 27, color)
      label('А С Т Р А    /    2 1   0 0', 235, 10, cream, 'Arial')
      label('Л И О Р А    Ф И Л Ь М', 17, 9, cream, 'Arial')
      frame(color, 1)
      break
    }
    case Print.Grand:
      rect(0, 0, w, h, '#0b202a')
      frame(gold, 2)
      label('Г Р А Н Д', 53, 47, cream, 'Georgia')
      label('Л  И  О  Р  А', 98, 20, gold, 'Georgia')
      for (const x of [18, 189]) rect(x, 97, 49, 2, gold)
      break
    case Print.Cinema:
    case Print.Hotel:
    case Print.Noodles: {
      const cinema = id === Print.Cinema,
        noodle = id === Print.Noodles
      const word = cinema ? 'КИНО' : noodle ? 'РАМЕН' : 'ОТЕЛЬ'
      rect(0, 0, w, h, cinema ? '#730f31' : noodle ? '#f06036' : '#112933')
      frame(noodle ? night : gold, 4)
      const dy = 222 / word.length
      for (let k = 0; k < word.length; k++)
        label(
          word[k],
          14 + (k + 0.5) * dy,
          dy * 0.9,
          noodle ? night : cream,
          cinema ? 'Exo 2 Variable' : 'Georgia',
        )
      break
    }
    case Print.Vinyl:
      rect(0, 0, w, h, '#8341c1')
      for (let j = 0; j < 12; j++) circle(53, 74, 67 - 3 * j, j % 2 ? '#261f40' : night)
      circle(53, 74, 24, '#ff736f')
      circle(53, 74, 5, night)
      label('ВИНИЛ', 172, 40, cream)
      label('Л И О Р А', 218, 16, '#ffcda1')
      break
    case Print.Botanic:
      rect(0, 0, w, h, '#122e2a')
      frame(mint, 2)
      for (let j = 0; j < 6; j++) {
        g.save()
        g.translate(128, 48)
        g.rotate(j * 1.047)
        g.fillStyle = '#6bd6a2'
        g.beginPath()
        g.ellipse(0, -18, 7, 15, 0, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
      label('БОТАНИКА', 94, 30, cream, 'Georgia')
      break
    case Print.Bazaar:
      rect(0, 0, w, h, '#611621')
      label('РЫНОК', 62, 68, cream)
      for (let j = 0; j < 14; j++) for (const y of [12, 111]) circle(11 + 18 * j, y, 3, gold)
      break
    case Print.Foundry:
    case Print.Customs:
      rect(0, 0, w, h, id === Print.Foundry ? '#f57a35' : '#52ddcd')
      for (let i = 0; i < 8; i++)
        polygon(
          [
            [34 * i - 25, 100],
            [34 * i - 6, 100],
            [34 * i + 9, 118],
            [34 * i - 10, 118],
          ],
          night,
        )
      label(id === Print.Foundry ? 'ЦЕХ   08' : 'ТАМОЖНЯ', 50, 59, night)
      break
    case Print.North:
      for (let i = 0; i < 4; i++) rect(14, 19 + i * 8, 228, 4, i % 2 ? gold : cream)
      label('СЕВЕРНАЯ', 82, 48, cream)
      break
    case Print.Park:
      rect(0, 0, w, h, '#1c5397')
      frame('#e1efff')
      label('P', 61, 88, '#ebf2f9', 'Arial', 75, 53)
      for (let i = 0; i < 3; i++) {
        const x = 105 + 41 * i
        polygon(
          [
            [x, 26],
            [x + 21, 26],
            [x + 44, 64],
            [x + 21, 102],
            [x, 102],
            [x + 22, 64],
          ],
          cream,
        )
      }
      break
    case Print.Peak:
      polygon(
        [
          [11, 61],
          [68, 11],
          [89, 32],
          [112, 22],
          [123, 32],
          [157, 9],
          [243, 61],
        ],
        '#8bc8ef',
      )
      polygon(
        [
          [48, 61],
          [67, 33],
          [85, 52],
          [112, 37],
          [134, 46],
          [159, 24],
          [176, 61],
        ],
        night,
      )
      label('ВЕРШИНА', 89, 42, cream)
      break
    case Print.Studio:
      for (let x = 8; x < 253; x += 9) {
        const y = 21 + Math.sin(x * 0.076) ** 2 * 29
        rect(x, 64 - y, 5, y * 2, '#472853')
      }
      label('ЗВУК', 57, 71, '#ff86b3', 'Exo 2 Variable')
      rect(40, 101, 176, 6, mint)
      break
    case Print.Bakery:
      rect(0, 0, w, h, '#ffe0a4')
      frame('#842727')
      label('ПЕКАРНЯ', 65, 43, '#672635', 'Georgia')
      for (const y of [26, 101]) rect(42, y, 172, 2, '#9a4a25')
  }
}
