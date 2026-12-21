import { random } from '../../shared/roads'

type Paint = CanvasRenderingContext2D
// Store backgrounds are painted once per scene. The glass and the frames are
// separate geometric layers, so mullions move across the interior at speed.
export function drawWindow(g: Paint, variant: number) {
  const pick = random(291 + variant * 97)
  const kind = variant % 4
  const light = [
    '#ffb465',
    '#65adca',
    '#fccb94',
    '#d6a2ff',
    '#76baa6',
    '#df8057',
    '#e99a74',
    '#73cded',
    '#eaa36e',
    '#6c93b1',
    '#ffd494',
    '#6281be',
    '#6fc6ce',
    '#ccc4a7',
    '#6a87a5',
    '#ee8f61',
  ][variant]
  const dark = '#0b1421'
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  const disc = (x: number, y: number, r: number, c: string) => {
    g.fillStyle = c
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  const shade = g.createLinearGradient(0, 0, 0, 128)
  shade.addColorStop(0, '#111522')
  shade.addColorStop(0.26, light)
  shade.addColorStop(0.89, '#2f2d32')
  shade.addColorStop(1, dark)
  g.fillStyle = shade
  g.fillRect(0, 0, 512, 128)
  rect(0, 0, 512, 128, '#071d304a')
  rect(0, 7, 512, 21, '#101926b5')
  for (let i = 0; i < 14; i++) {
    const x = i * 39
    rect(x, 18, 2, 100, '#13203152')
    if (i % 3 === 0) rect(x, 8, 18, 91, '#111822a0')
  }
  // A matching interior gives the landmark its own ground floor. These
  // four windows occupy existing tiles and use the same parallax shader.
  const word = (s: string, x: number, y: number, size: number, ink: string) => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = 'bold ' + size + 'px "Exo 2 Variable", Arial'
    g.fillStyle = ink
    g.fillText(s, x, y)
  }
  if (variant === 8) {
    rect(0, 0, 512, 128, '#331326')
    for (let i = 0; i < 32; i++) rect(i * 16, 0, 6, 128, i % 3 ? '#60132d' : '#821736')
    for (let j = 0; j < 3; j++) {
      const x = 61 + j * 155
      rect(x, 27, 101, 65, dark)
      rect(x + 6, 33, 89, 52, '#763731')
      rect(x + 14, 45, 34, 46, '#f4be68')
      rect(x + 19, 62, 23, 2, dark)
      rect(x + 19, 67, 19, 2, dark)
      rect(x + 56, 58, 26, 21, '#241829')
      rect(x + 58, 60, 22, 8, '#c18061')
      for (const y of [25, 91]) rect(x - 4, y, 109, 3, '#ffd390')
      word(String(j + 1), x + 51, 14, 19, '#fee5ac')
    }
    rect(0, 87, 512, 31, '#532835')
    for (const y of [87, 94, 112]) rect(0, y, 512, 2, '#d2984c')
    for (let i = 0; i < 40; i++) disc(9 + 13 * i, 8, i % 3 ? 1.85 : 2.7, '#ffdfa4')
    return
  }
  if (variant === 12) {
    rect(0, 0, 512, 128, '#391f19')
    for (let j = 0; j < 41; j++) rect(j * 13, 0, 5, 128, j % 3 ? '#753a21' : '#954725')
    for (const x of [62, 171, 341, 450]) {
      rect(x - 14, 0, 28, 118, '#271c25')
      for (let j = 0; j < 5; j++) {
        const px = x + (j - 2) * 6,
          h = 24 + pick() * 27
        rect(px, 0, 1, h, '#a87c45')
        rect(px - 1, h, 4, 12, '#ffce6f')
      }
      rect(x - 43, 88, 86, 22, '#b5733f')
      rect(x - 43, 88, 86, 3, '#ffe196')
      for (const a of [-28, 24]) rect(x + a, 73, 7, 16, dark)
    }
    for (const x of [10, 120, 206, 301, 395, 495]) rect(x, 0, 3, 116, '#f7b963')
    rect(0, 108, 512, 20, '#915740')
    rect(0, 115, 512, 6, '#e39a54')
    rect(209, 12, 89, 96, dark)
    word('G', 254, 55, 42, '#ffdb86')
    return
  }
  if (variant === 11) {
    rect(0, 0, 512, 128, '#164a49')
    for (let j = 0; j < 15; j++) rect(j * 39, 0, 3, 128, '#102529')
    for (let j = 0; j < 28; j++) {
      const x = pick() * 512,
        y = 99 + pick() * 23
      const h = 30 + pick() * 59
      rect(x, y - h, 3, h, '#5d4a27')
      for (let i = 0; i < 27; i++) {
        const u = x + 30 * (pick() - 0.5),
          v = y - h + 28 * pick()
        g.fillStyle = ['#4caa7b', '#357551', '#204435', '#bfc167'][i % 4]
        g.beginPath()
        g.ellipse(u, v, 2 + pick() * 5, 10, pick() * 3, 0, Math.PI * 2)
        g.fill()
      }
      rect(x - 10, y - 14, 21, 14, '#bf7450')
      rect(x - 13, y - 17, 27, 4, '#dc9864')
    }
    for (let j = 0; j < 9; j++) rect(9 + j * 61, 11, 41, 3, '#f8f3ae')
    return
  }
  if (variant === 15) {
    // Produce bins, piled fruit, chalk cards and the slatted timber counter.
    rect(0, 0, 512, 128, '#5b3525')
    for (let j = 0; j < 9; j++) rect(0, 4 + 14 * j, 512, 11, '#8c5733')
    for (let i = 0; i < 6; i++) {
      const x = 5 + i * 84
      rect(x, 0, 80, 83, '#312123')
      const colors = ['#c63729', '#e98b32', '#7baf40', '#96284b', '#eeb836', '#46925f']
      for (let j = 0; j < 55; j++) {
        const u = x + 6 + pick() * 68,
          v = 7 + pick() * 61
        disc(u, v + 3, 6, dark)
        disc(u, v, 6, colors[i])
        disc(u - 2, v - 2, 1.7, '#ffe798')
      }
      rect(x, 74, 80, 8, '#d39154')
      rect(x + 19, 71, 41, 19, '#201d1c')
      rect(x + 24, 75, 28, 3, '#f6dbac')
      rect(x + 24, 81, 17, 2, '#d7c5ad')
    }
    return
  }
  const cans = (x: number, y: number, w: number) => {
    for (let i = 0; i < w - 8; i += 6) {
      const h = 3 + pick() * 7
      rect(x + i, y - h, 4, h, [dark, light, '#dd5341', '#6996a4', '#f9dec2'][Math.floor(pick() * 5)])
      rect(x + i + 1, y - h - 2, 2, 2, '#291c1d')
      rect(x + i, y - h * 0.55, 4, 1, '#e1c2ad')
    }
  }
  if (kind === 0) {
    // Counter, menu boards, back bar, small tables and low pendant lights.
    for (let i = 0; i < 4; i++) {
      const x = i * 129 + 7
      rect(x, 34, 91, 27, '#1d2026')
      for (let a = 0; a < 3; a++) {
        rect(x + 6 + a * 29, 38, 18, 3, light)
        for (let j = 0; j < 4; j++) rect(x + 6 + a * 29, 45 + j * 3, 12 + pick() * 11, 1, '#d6c3aa')
      }
      cans(x, 80, 128)
    }
    rect(0, 79, 512, 24, '#271d22')
    rect(0, 80, 512, 3, light)
    for (let i = 0; i < 11; i++) {
      const x = i * 49 + 21
      rect(x, 24, 1, 19, dark)
      rect(x - 6, 41, 12, 4, dark)
      disc(x, 47, 3, '#fff1cf')
      rect(x - 18, 96, 34, 4, dark)
      rect(x - 2, 99, 5, 24, dark)
      for (const dx of [-21, 21]) {
        rect(x + dx, 92, 3, 30, dark)
        rect(x + dx - (dx > 0 ? 9 : 0), 104, 12, 3, dark)
      }
    }
  } else if (kind === 1) {
    // A convenience store. Leave a doorway near the centre.
    for (let i = 0; i < 5; i++) {
      const x = i * 98 + 10
      if (i === 2) {
        rect(x + 16, 34, 72, 83, '#173043')
        rect(x + 22, 40, 60, 35, light)
        continue
      }
      rect(x, 34, 95, 80, '#1a202d')
      for (let j = 0; j < 5; j++) {
        cans(x + 4, 49 + j * 14, 95)
        rect(x, 49 + j * 14, 95, 2, '#decdb8')
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = i * 130 + 12
      rect(x, 85, 94, 40, dark)
      rect(x + 5, 88, 84, 15, light)
      rect(x + 6, 92, 38, 3, '#28435b')
      rect(x + 6, 97, 29, 1, dark)
    }
  } else if (kind === 2) {
    // Service bays, pit tools, wheels and fluorescent wall fixtures.
    for (let i = 0; i < 3; i++) {
      const x = i * 162 + 18
      for (let j = 0; j < 13; j++) rect(x, 38 + j * 5, 151, 2, '#10182655')
      rect(x + 2, 38, 39, 38, dark)
      for (let j = 0; j < 5; j++) rect(x + 6 + 6 * j, 44, 3, 10 + pick() * 20, '#8698a6')
      rect(x, 79, 54, 31, '#69241f')
      for (let j = 0; j < 4; j++) rect(x + 3, 82 + 6 * j, 48, 2, '#a16e61')
      for (const a of [67, 140]) {
        rect(x + a, 26, 9, 90, '#201b28')
        rect(x + a, 52, 4, 15, light)
      }
      rect(x + 77, 92, 60, 6, dark)
      for (const a of [89, 121]) {
        disc(x + a, 87, 13, dark)
        disc(x + a, 87, 6, '#81919d')
      }
      rect(x + 78, 74, 50, 11, '#27303d')
    }
  } else {
    // Record shop with two posters, vinyl bins and turntables.
    for (let i = 0; i < 8; i++) {
      const x = i * 63 + 8
      rect(x, 33, 51, 52, '#12223a')
      disc(x + 25, 58, 19, '#091320')
      disc(x + 25, 58, 8, i % 2 ? light : '#f57858')
      rect(x + 3, 37, 32, 2, light)
      rect(x, 98, 53, 24, dark)
      for (let a = 0; a < 49; a += 3) rect(x + a, 87 + pick() * 5, 2, 10, pick() < 0.5 ? light : '#4c5967')
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = i * 102 + 21
    rect(x, 18, 64, 7, '#233c4e')
    rect(x + 1, 22, 62, 3, '#fff8ce')
    rect(x - 3, 110, 83, 18, '#0a142967')
  }
  // Keep the bottom dark where the window meets the sill.
  rect(0, 119, 512, 9, dark)
}

export function drawCanopy(g: Paint, id: number) {
  const pick = random(9802 + id)
  const pine = id < 2
  g.clearRect(0, 0, 512, 384)
  const branch = (x: number, y: number, u: number, v: number, w: number, c: string) => {
    g.lineWidth = w
    g.strokeStyle = c
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(u, v)
    g.stroke()
  }
  branch(256, 378, 256, 100, pine ? 13 : 19, '#251f2a')
  branch(260, 373, 260, 95, 3, '#665048')
  if (pine) {
    for (let j = 0; j < 51; j++) {
      const y = 8 + j * 6.2
      const reach = (12 + j * 3.8) * (0.7 + pick() * 0.34)
      for (const sign of [-1, 1]) {
        const x = 256 + reach * sign
        const v = y + 8 + pick() * 24
        branch(256, y, x, v, 5, '#18252b')
        for (let k = 0; k < 52; k++) {
          const t = pick(),
            a = 256 + (x - 256) * t,
            b = y + (v - y) * t
          const h = (6 + pick() * 24) * (1 - 0.5 * t)
          const hue = pick()
          branch(
            a,
            b,
            a + sign * h * (0.45 + pick()),
            b + h * (pick() - 0.27),
            2 + pick() * 7,
            hue < 0.4 ? '#122f36' : hue < 0.8 ? '#18423e' : hue < 0.96 ? '#28554b' : '#458279',
          )
        }
      }
    }
  } else {
    for (let j = 0; j < 55; j++) {
      const t = pick() * Math.PI * 2,
        r = Math.sqrt(pick())
      const x = 256 + 167 * Math.sin(t) * r,
        y = 146 + 98 * Math.cos(t) * r
      branch(256, 290, x, y, 3 + pick() * 5, '#271f2c')
      for (let i = 0; i < 130; i++) {
        const a = pick() * Math.PI * 2,
          h = Math.sqrt(pick()),
          dx = 48 * Math.cos(a) * h,
          dy = 42 * Math.sin(a) * h
        const k = Math.floor(Math.min(3, Math.max(0, pick() * 2.9 - dy * 0.032 + (0.18 - dx * 0.005))))
        g.fillStyle = (
          id === 2
            ? ['#12262a', '#1b413f', '#25584c', '#4b7865']
            : ['#312335', '#663749', '#9e5260', '#e58e89']
        )[k]
        g.beginPath()
        g.ellipse(x + dx, y + dy, 2 + pick() * 8, 2 + pick() * 3, a, 0, Math.PI * 2)
        g.fill()
      }
    }
  }
}
