import type { Batch, Point } from '../geometry'

// Share the existing 2048² atlas. Reversible turn arrows occupy the first
// 224 px of slots 2+3. The four banners fill the remaining 800 × 128 px.
// The other half of 27 holds two unlit freight surfaces.
type Pen = CanvasRenderingContext2D
export function streetPrints(g: Pen) {
  for (let id = 0; id < 4; id++) {
    g.save()
    g.translate(1248 + 400 * (id % 2), 64 * (id >> 1))
    g.beginPath()
    g.rect(0, 0, 400, 64)
    g.clip()
    const ink = ['#160d32', '#062139', '#220d14', '#081f28'][id]
    const accent = ['#ff548c', '#55deee', '#ffab38', '#b7f183'][id]
    const wash = g.createLinearGradient(0, 0, 390, 68)
    wash.addColorStop(0, ink)
    wash.addColorStop(1, ['#732667', '#19568a', '#a52615', '#18705d'][id])
    g.fillStyle = wash
    g.fillRect(0, 0, 400, 64)
    const path = (color: string, ...q: number[]) => {
      g.beginPath()
      for (let i = 0; i < q.length; i += 2) g.lineTo(q[i], q[i + 1])
      g.fillStyle = color
      g.fill()
    }
    const circle = (x: number, y: number, r: number, color: string) => {
      g.fillStyle = color
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
    const type = (s: string, x: number, y: number, w: number, h: number, color: string) => {
      g.save()
      g.font = 'italic 900 ' + h + 'px "Arial Black",Arial,sans-serif'
      g.translate(x, y)
      g.scale(w / g.measureText(s).width, 1)
      g.fillStyle = color
      g.fillText(s, 0, 0)
      g.restore()
    }
    if (id === 0) {
      circle(312, 36, 32, '#ffbd74')
      for (let i = 0; i < 8; i++) {
        g.fillStyle = '#bc2568'
        g.fillRect(278, 28 + i * 4, 68, 1 + i * 0.33)
      }
      for (let i = 0; i < 36; i++) {
        const h = 7 + ((i * 71) % 27)
        g.fillStyle = ink
        g.fillRect(215 + i * 5, 60 - h, 6, h + 6)
        g.fillStyle = accent
        g.fillRect(216 + i * 5, 62 - h, 2, 2)
      }
      type('ЛИОРА', 15, 42, 156, 44, '#fff2db')
      type('FM', 174, 42, 54, 44, accent)
      type('98.6   /   НОЧНОЙ ЭФИР', 20, 55, 164, 10, accent)
    } else if (id === 1) {
      path(accent, 199, 64, 258, 25, 273, 30, 308, 6, 389, 64)
      path('#f7f6dd', 274, 30, 308, 6, 339, 28, 311, 17, 303, 28, 308, 15)
      path(ink, 245, 64, 295, 37, 312, 41, 348, 25, 410, 64)
      for (let i = 0; i < 7; i++)
        path('#9eeaff', 334 + i * 10, 50, 352 + i * 10, 30, 357 + i * 10, 30, 339 + i * 10, 50)
      type('ПОЛЮС', 17, 44, 183, 47, '#efffff')
      type('ВЫШЕ ОБЛАКОВ', 22, 56, 139, 10, accent)
    } else if (id === 2) {
      for (let i = 0; i < 10; i++)
        path(i % 2 ? ink : accent, 202 + i * 18, 66, 243 + i * 18, -1, 253 + i * 18, -1, 212 + i * 18, 66)
      circle(308, 32, 46, ink)
      circle(308, 32, 33, accent)
      circle(308, 32, 29, ink)
      for (let i = 0; i < 5; i++) {
        g.save()
        g.translate(308, 32)
        g.rotate(i * 1.25664)
        path('#ffdfab', -4, 0, -9, -23, -3, -25, 6, 0)
        g.restore()
      }
      circle(308, 32, 7, accent)
      type('РОТОР', 16, 44, 181, 46, '#fff2de')
      type('ШИНЫ   /   ДИСКИ', 20, 56, 144, 10, accent)
    } else {
      circle(316, 32, 44, '#ffd268')
      for (let i = 0; i < 3; i++) {
        g.save()
        g.translate(315, 67)
        g.rotate((i - 1) * 0.51)
        path(ink, -3, 10, -1, -43, 2, -43, 4, 10)
        for (let j = -3; j <= 3; j++) {
          g.save()
          g.translate(0, -41)
          g.rotate(j * 0.62)
          path(ink, 0, 0, -5, -16, 0, -34, 3, -17)
          g.restore()
        }
        g.restore()
      }
      type('МИРАЖ', 15, 44, 192, 46, '#ffedc3')
      type('ОТЕЛЬ У МОРЯ', 21, 56, 137, 10, accent)
    }
    g.fillStyle = '#07122435'
    for (let y = 0; y < 64; y += 3) g.fillRect(0, y, 400, 1)
    g.restore()
  }
  g.save()
  g.translate(1792, 768)
  let seed = 192
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let j = 0; j < 6; j++) {
    const x = j * 22
    g.fillStyle = ['#b7804a', '#d19a65', '#c38c53'][j % 3]
    g.fillRect(x, 0, 22, 128)
    for (let k = 0; k < 44; k++) {
      g.fillStyle = rand() < 0.5 ? '#ffe8ba29' : '#461c1035'
      g.fillRect(x + rand() * 21, rand() * 128, rand() * 1.4, 4 + rand() * 54)
    }
    g.fillStyle = '#4b3024'
    g.fillRect(x, 0, 1.3, 128)
    g.fillStyle = '#f3bd89'
    g.fillRect(x + 1.3, 0, 1, 128)
  }
  g.translate(128, 0)
  g.fillStyle = '#eae6cd'
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = '#152033'
  g.fillRect(4, 5, 120, 26)
  g.font = '900 21px Arial'
  g.fillStyle = '#ffde8e'
  g.fillText('ONX   /   04', 10, 26)
  g.fillStyle = '#132134'
  for (let i = 8; i < 118;) {
    const w = 1 + Math.floor(rand() * 4)
    g.fillRect(i, 37, w, 28)
    i += w + 1 + Math.floor(rand() * 3)
  }
  g.font = 'bold 13px monospace'
  g.fillText('LR-061  88 KG', 9, 80)
  for (const x of [20, 46]) {
    g.fillRect(x - 3, 97, 6, 22)
    g.beginPath()
    g.moveTo(x - 10, 102)
    g.lineTo(x, 88)
    g.lineTo(x + 10, 102)
    g.fill()
  }
  g.fillRect(8, 119, 51, 3)
  g.fillStyle = '#b63918'
  g.fillRect(66, 88, 53, 34)
  g.fillStyle = '#fff1dc'
  g.font = 'bold 17px Arial'
  g.fillText('ВЕРХ', 68, 111)
  g.restore()
  // Cast iron grate, inspection hatch and an individual warning tile.
  // Each recess has a shadow edge and a worn rim at normal mip levels.
  g.save()
  g.translate(1792, 384)
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  const disk = (x: number, y: number, r: number, c: string) => {
    g.fillStyle = c
    g.beginPath()
    g.arc(x, y, r, 0, 2 * Math.PI)
    g.fill()
  }
  rect(0, 0, 256, 128, '#252a2c')
  for (let i = 0; i < 2; i++) {
    const x = i * 96
    rect(x + 5, 5, 86, 118, '#92918a')
    rect(x + 7, 7, 82, 114, '#56585b')
    rect(x + 12, 14, 72, 100, '#222828')
    rect(x + 14, 16, 68, 96, '#686960')
    for (const a of [12, 84])
      for (const y of [11, 117]) {
        disk(x + a, y, 4, '#15191e')
        disk(x + a, y - 1, 2.5, '#a4a6a2')
      }
  }
  for (let j = 0; j < 9; j++)
    for (const x of [17, 51]) {
      rect(x, 18 + j * 10.7, 28, 8.1, '#939490')
      rect(x, 18 + j * 10.7, 28, 6.5, '#191f24')
    }
  g.save()
  g.translate(144, 64)
  g.scale(1, 1.32)
  for (const [r, col] of [
    [33, '#a5a193'],
    [31, '#222625'],
    [28, '#5c605b'],
    [24, '#272c2d'],
    [22, '#74766d'],
  ] as const)
    disk(0, 0, r, col)
  for (let i = 0; i < 12; i++) {
    g.rotate(Math.PI / 6)
    rect(-1.6, -20, 3, 12, '#383a39')
  }
  disk(0, 0, 9, '#292b29')
  disk(0, 0, 6, '#a59672')
  g.restore()
  rect(192, 0, 64, 128, '#785835')
  rect(195, 3, 58, 122, '#c99c4b')
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 10; j++) {
      const x = 201 + i * 11.4,
        y = 10 + j * 12
      disk(x, y + 1, 4.2, '#856230')
      disk(x, y, 3.6, '#ffda76')
      disk(x, y + 0.8, 2.8, '#d9a74b')
    }
  g.restore()
}

export function pavementInset(b: Batch, points: [Point, Point, Point, Point], id: number) {
  b.quad(
    ...points,
    0xffffff,
    16.125,
    ((id === 2 ? 64 : 96) - 6) / 2048,
    122 / 2048,
    (1795 + id * 96) / 2048,
    1 - 509 / 2048,
  )
}

export function printFace(b: Batch, points: [Point, Point, Point, Point], id: number, lit = true) {
  const x = lit ? 1248 + 400 * (id % 2) : 1792 + 128 * id
  const y = lit ? 64 * (id >> 1) : 768
  const w = lit ? 400 : 128,
    h = lit ? 64 : 128
  b.quad(
    ...points,
    0xffffff,
    lit ? 3 : 16.125,
    (w - 6) / 2048,
    (h - 6) / 2048,
    (x + 3) / 2048,
    1 - (y + h - 3) / 2048,
  )
}
