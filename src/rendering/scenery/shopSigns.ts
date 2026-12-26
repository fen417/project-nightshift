// 512 × 128 logical units. The city atlas packs two short prints in one
// cell, so leave a dark gutter for the smallest oblique mip levels.
type Paint = CanvasRenderingContext2D
const names: Record<number, string> = {
  1: 'В ЭФИРЕ   /   ЛИОРА',
  4: 'М А Р К Е Т',
  5: 'СЕВЕРНАЯ КОЛЛЕКЦИЯ',
  6: 'О П Т И К А',
  8: 'ПЕКАРНЯ',
  10: 'МОДА И СТИЛЬ',
  12: 'L I O R A   •   F M',
  13: 'КОФЕ С СОБОЙ',
  14: 'АВТОЗАПЧАСТИ',
  30: 'СВЕЖИЕ ПРОДУКТЫ',
  31: 'ЭЛЕКТРОНИКА',
  32: 'КОФЕ   •   ЗАВТРАКИ',
  33: 'ГОРОДСКАЯ ЛИНИЯ',
  34: 'ПОРТ ЛИОРА',
  35: 'ГРУЗОВОЙ ТЕРМИНАЛ',
}

export function shopSign(g: Paint, id: number, name: string, light: string) {
  if (!names[id]) return false
  const cream = '#fff1cf'
  const cafe = id === 8 || id === 13 || id === 32,
    radio = id === 1 || id === 12
  const ink = radio ? '#210f22' : cafe ? '#35191b' : id === 30 ? '#10392d' : id === 4 ? '#391d12' : '#0b192b'
  const bg = g.createLinearGradient(0, 0, 0, 128)
  bg.addColorStop(0, '#030914')
  bg.addColorStop(0.18, ink)
  bg.addColorStop(0.92, ink)
  bg.addColorStop(1, '#030914')
  g.fillStyle = bg
  g.fillRect(0, 0, 512, 128)
  const line = (c: string, width: number, ...p: number[]) => {
    g.lineWidth = width
    g.strokeStyle = c
    g.beginPath()
    g.moveTo(p[0], p[1])
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
    g.stroke()
  }
  const arc = (x: number, y: number, r: number, c: string, width: number, start = 0, end = 2 * Math.PI) => {
    g.beginPath()
    g.arc(x, y, r, start, end)
    g.strokeStyle = c
    g.lineWidth = width
    g.stroke()
  }
  const title = (
    text: string,
    x: number,
    y: number,
    size: number,
    width: number,
    c: string,
    font: string,
  ) => {
    g.font = font.replace('@', String(size))
    g.fillStyle = c
    g.fillText(text, x, y, width)
  }
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.shadowColor = light
  g.shadowBlur = 8
  const oswald = '700 @px Oswald, Arial'
  const exo = 'italic 900 @px "Exo 2 Variable", Arial'
  if (radio) {
    for (let j = 0; j < 25; j++) {
      const h = 4 + Math.abs(Math.sin(j * 2.47)) * (j === 12 ? 48 : 35) * (1 - 0.42 * Math.cos(j * 0.48))
      for (const x of [15 + j * 5, 497 - j * 5]) line(light + 'bf', 3, x, 64 - h, x, 64 + h)
    }
    g.shadowBlur = 14
    title(id === 12 ? '98.6' : 'LIORA', 256, 51, 86, 228, light, exo)
    g.shadowBlur = 0
    title(names[id], 256, 104, 20, 226, cream, oswald)
    return true
  }
  if (id === 32 || id === 13) {
    line(light, 6, 34, 58, 43, 91, 87, 91, 98, 58, 34, 58)
    arc(100, 71, 12, light, 5, -1.7, 1.9)
    line(cream, 5, 26, 102, 108, 102)
    for (const x of [51, 67, 83]) line(cream, 4, x, 46, x - 4, 36, x + 2, 24)
  } else if (id === 8 || id === 10 || id === 31) {
    arc(68, 64, 39, light, 6, id === 8 ? 0.7 : 0, id === 8 ? 5.6 : 6.29)
    if (id === 8) arc(84, 64, 31, cream, 4, 1.55, 4.72)
    else {
      g.save()
      g.translate(68, 64)
      g.rotate(-0.58)
      g.scale(1, 0.34)
      arc(0, 0, 57, cream, 8)
      g.restore()
    }
  } else if (id === 30 || id === 4) {
    if (id === 30) {
      line(light, 6, 35, 33, 65, 43, 71, 73, 41, 61, 35, 33)
      line(cream, 6, 101, 25, 79, 39, 73, 63, 98, 52, 101, 25)
      line(light, 5, 70, 71, 70, 99, 43, 99, 97, 99)
    } else {
      for (let j = 0; j < 3; j++)
        line(j === 1 ? cream : light, 10, 26 + j * 20, 88, 53 + j * 20, 40, 73 + j * 20, 74)
    }
  } else if (id === 6) {
    arc(43, 66, 21, light, 6)
    arc(99, 66, 21, light, 6)
    line(cream, 4, 61, 58, 78, 58)
    line(cream, 4, 33, 67, 43, 57)
    line(cream, 4, 88, 67, 98, 57)
  } else if (id === 14) {
    arc(68, 64, 37, light, 8)
    arc(68, 64, 12, cream, 5)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      line(
        light,
        5,
        68 + 16 * Math.cos(a),
        64 + 16 * Math.sin(a),
        68 + 32 * Math.cos(a + 0.34),
        64 + 32 * Math.sin(a + 0.34),
      )
    }
  } else if (id === 34) {
    line(light, 6, 20, 64, 111, 64, 95, 83, 36, 83, 20, 64)
    line(cream, 6, 47, 60, 47, 46, 88, 46, 88, 60)
    line(cream, 6, 67, 46, 67, 26, 98, 26)
    for (const x of [32, 58, 84]) line(light, 5, x, 102, x + 12, 96, x + 24, 102)
  } else if (id === 35) {
    for (const x of [27, 65]) line(light, 8, x, 42, x + 24, 42, x + 42, 64, x + 24, 87, x, 87)
  } else if (id === 33) {
    arc(68, 64, 38, light, 5)
    line(cream, 6, 68, 18, 68, 109)
    line(light, 4, 24, 64, 112, 64)
    g.beginPath()
    g.ellipse(68, 64, 17, 38, 0, 0, Math.PI * 2)
    g.stroke()
  } else {
    line(light, 7, 23, 91, 61, 31, 107, 91, 53, 91)
    line(cream, 5, 42, 63, 61, 79, 84, 55, 116, 91)
  }
  g.shadowBlur = 0
  line(light + '95', 2, 139, 23, 139, 105)
  const cx = 321
  g.shadowColor = light
  g.shadowBlur = 8
  title(
    name,
    cx,
    52,
    70,
    318,
    cafe || id === 30 ? cream : light,
    cafe ? 'bold @px Georgia' : id === 6 || id === 4 ? exo : oswald,
  )
  g.shadowBlur = 0
  title(names[id], cx, 100, 20, 270, cafe ? light : cream, oswald)
  for (const x of [159, 460]) line(light, 2, x, 100, x + 20, 100)
  return true
}
