import type { Car } from '../../shared/physics'
import type { Model } from '../../shared/catalog'

type Screen = CanvasRenderingContext2D
export const illumination: Record<Model['shape'], string> = {
  coupe: '#30efca',
  hatch: '#f78a3b',
  fastback: '#ff7433',
  sedan: '#b1c8ff',
  suv: '#f1b65d',
  gt: '#ba8aff',
  sport: '#fe3241',
  yarix: '#96ffb0',
  volf: '#829aff',
  verto: '#ffe9c6',
}
function dial(
  g: Screen,
  x: number,
  y: number,
  r: number,
  amount: number,
  top: number,
  step: number,
  color: string,
  tach = false,
  unit = 'km/h',
  style: 'standard' | 'ice' | 'blue' = 'standard',
) {
  const mint = style === 'ice',
    blue = style === 'blue'
  const ink = mint ? '#173339' : blue ? '#a2bfff' : '#eff9ff'
  if (mint || blue) {
    const disc = g.createRadialGradient(x, y, r * 0.47, x, y, r)
    disc.addColorStop(0, mint ? '#122128' : '#10111a')
    disc.addColorStop(0.24, mint ? '#213638' : '#0d121e')
    disc.addColorStop(0.26, mint ? '#84b0a2' : '#10172d')
    disc.addColorStop(0.84, mint ? '#a3cfbc' : '#08122d')
    disc.addColorStop(1, mint ? '#53877f' : '#081434')
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fillStyle = disc
    g.fill()
  }
  const angle = (t: number) => Math.PI * (0.74 + 1.52 * t)
  const ring = (d: number, w: number, c: string, a = 0, b = 2 * Math.PI) => {
    g.beginPath()
    g.strokeStyle = c
    g.lineWidth = w
    g.arc(x, y, d, Math.min(a, b), Math.max(a, b))
    g.stroke()
  }
  // Keep the highlight concentric with the instrument, including the offset
  // three-dial cluster. The whole surround moves with the gauge texture.
  ring(r + 4, 6, '#161e2c')
  ring(r + 3, 3, '#9ba8b7', Math.PI * 1.07, Math.PI * 1.73)
  ring(r + 3, 2, '#62738a', Math.PI * 0.05, Math.PI * 0.65)
  ring(r, 6, '#414e66')
  ring(r - 7, 2, color)
  ring(0.83 * r, 3, '#293149', angle(0), angle(1))
  if (tach) ring(0.82 * r, 8, '#fb3627', angle(0.815), angle(1))
  const n = top / step
  g.font = 'bold ' + Math.round(r * 0.177) + 'px Arial'
  for (let i = 0; i <= n * 5; i++) {
    const a = angle(i / n / 5)
    const dx = r * Math.cos(a),
      dy = r * Math.sin(a)
    const major = i % 5 === 0
    g.strokeStyle = tach && i / n / 5 > 0.81 ? '#ff422a' : major ? ink : mint ? '#254444' : color
    g.lineWidth = major ? 3.6 : 1.7
    g.beginPath()
    g.moveTo(x + dx * 0.913, y + dy * 0.913)
    g.lineTo(x + dx * (major ? 0.787 : 0.854), y + dy * (major ? 0.787 : 0.854))
    g.stroke()
    if (major) {
      g.fillStyle = ink
      g.fillText(String((i / 5) * step), x + dx * 0.649, y + dy * 0.649 + r * 0.069)
    }
  }
  const a = angle(Math.min(amount / top, 1))
  g.strokeStyle = '#ff4738'
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(x - r * 0.12 * Math.cos(a), y - r * 0.12 * Math.sin(a))
  g.lineTo(x + r * 0.86 * Math.cos(a), y + r * 0.86 * Math.sin(a))
  g.stroke()
  ring(0.079 * r, 8, '#aec5cd')
  g.fillStyle = mint ? '#c8f8e7' : color
  g.font = 'bold ' + Math.round(r * 0.143) + 'px Arial'
  g.fillText(tach ? '×1000' : unit, x, y + 0.44 * r)
}
function segment(g: Screen, x: number, digit: number, color: string) {
  const bits = [126, 48, 109, 121, 51, 91, 95, 112, 127, 123][digit]
  g.save()
  g.translate(x, 51)
  g.transform(1, 0, -0.07, 1, 0, 0)
  for (const [i, [a, b, dx, dy]] of [
    [7, 0, 54, 0],
    [68, 8, 0, 51],
    [68, 74, 0, 51],
    [7, 133, 54, 0],
    [0, 74, 0, 51],
    [0, 8, 0, 51],
    [7, 66, 54, 0],
  ].entries()) {
    g.lineWidth = 12
    g.strokeStyle = bits & (64 >> i) ? color : '#0c201a'
    g.beginPath()
    g.moveTo(a, b)
    g.lineTo(a + dx, b + dy)
    g.stroke()
  }
  g.restore()
}
export function gauges(g: Screen, c: Car, parked = false) {
  const shape = c.spec.shape,
    color = illumination[shape]
  const speed = Math.round(c.groundSpeed * 3.6),
    tach = c.rpm / 1000
  const gear = parked
    ? shape === 'yarix' || shape === 'volf'
      ? 'N'
      : 'P'
    : c.gear < 0
      ? 'R'
      : c.gear === 0
        ? 'N'
        : String(c.gear)
  const max = Math.ceil(c.spec.max / 40) * 40
  g.fillStyle = '#030811'
  g.fillRect(0, 0, 568, 256)
  g.textAlign = 'center'
  if (shape === 'yarix') {
    // Period vacuum-fluorescent cluster. The speed is nearest the driver's
    // line of sight. Keep signals, the tach arc and gear readable at night.
    g.fillStyle = '#02070a'
    g.fillRect(0, 0, 568, 256)
    const value = String(speed).padStart(3, ' ')
    g.save()
    g.translate(25, -3)
    g.scale(0.91, 1.06)
    for (let i = 0; i < 3; i++) if (value[i] !== ' ') segment(g, i * 88, Number(value[i]), color)
    g.restore()
    for (let j = 0; j <= 28; j++) {
      const x = 292 + j * 8.37,
        y = 129 - 52 * Math.sin(j / 20)
      g.fillStyle = tach * 4 >= j ? (j >= 23 ? '#ff7546' : color) : '#12312b'
      g.fillRect(x, y, 6, 19 + j * 0.2)
      if (j % 4 === 0) {
        g.font = 'bold 25px monospace'
        g.fillStyle = j >= 24 ? '#ec4e2d' : color
        g.fillText(String(j / 4), x, y - 9)
      }
    }
    g.fillStyle = color
    g.font = 'bold 26px monospace'
    g.fillText('×1000', 441, 145)
    g.font = 'bold 31px monospace'
    g.fillText('km/h', 209, 227)
    g.font = 'bold 44px monospace'
    g.fillText(gear, 328, 211)
    g.font = 'bold 27px monospace'
    g.fillText(String(Math.round(c.rpm)).padStart(4, '0') + ' rpm', 450, 206)
    for (const side of [-1, 1]) {
      const x = side < 0 ? 55 : 515
      if (c.turnSignal?.lit !== side) continue
      g.fillStyle = '#65ffa2'
      g.beginPath()
      g.moveTo(x + side * 19, 27)
      g.lineTo(x - side * 4, 11)
      g.lineTo(x - side * 4, 43)
      g.fill()
      g.fillRect(x - side * 4, 20, -side * 16, 14)
    }
  } else if (shape === 'volf') {
    dial(g, 119, 132, 100, tach, 8, 1, '#5c83ff', true, '', 'blue')
    dial(g, 449, 132, 100, speed, max, 20, '#5c83ff', false, 'km/h', 'blue')
    g.fillStyle = '#310b11'
    g.fillRect(229, 57, 109, 145)
    g.fillStyle = '#ff4d36'
    g.font = 'bold 48px monospace'
    g.fillText(String(speed), 284, 111)
    g.font = 'bold 20px monospace'
    g.fillText('km/h', 284, 137)
    g.fillRect(236, 147, 95, 2)
    g.font = 'bold 35px monospace'
    g.fillText(gear, 284, 186)
  } else if (shape === 'verto') {
    const scale = '#88bfb3'
    dial(g, 91, 143, 77, tach, 8, 1, scale, true, '', 'ice')
    dial(g, 284, 125, 110, speed, max, 20, scale, false, 'km/h', 'ice')
    dial(g, 475, 143, 76, Math.abs(c.accel), 16, 4, scale, false, 'm/s²', 'ice')
    g.fillStyle = '#071414'
    g.fillRect(236, 189, 96, 34)
    g.fillStyle = '#9ad4bc'
    g.font = 'bold 29px monospace'
    g.fillText(gear + ' ' + speed, 284, 217)
  } else if (shape === 'sport' || shape === 'hatch' || shape === 'gt') {
    const cx = 284
    dial(g, cx, 126, 117, tach, 8, 1, color, true)
    g.font = 'italic 900 68px Arial'
    g.fillStyle = '#f3faff'
    g.fillText(String(speed), 87, 150)
    g.fillStyle = color
    g.fillText(gear, 475, 149)
    g.font = 'bold 24px Arial'
    g.fillText('KM/H', 90, 189)
    g.fillText('GEAR', 474, 189)
    for (let i = 0; i < 7; i++) {
      g.fillStyle = tach > i + 1 ? (i >= 5 ? '#ff522d' : color) : '#19283a'
      g.fillRect(30 + 18 * i, 44, 13, 11)
      g.fillRect(416 + 18 * i, 44, 13, 11)
    }
  } else {
    dial(g, 125, 128, 108, tach, 8, 1, color, true)
    dial(g, 443, 128, 108, speed, max, max > 240 ? 40 : 20, color)
    const lcd = color
    g.fillStyle = lcd
    g.font = 'bold 57px monospace'
    g.fillText(String(speed), 284, 132)
    g.font = 'bold 20px Arial'
    g.fillText('KM/H', 284, 158)
    g.font = 'bold 36px monospace'
    g.fillText(gear, 284, 202)
    for (let i = 0; i < 6; i++) {
      g.fillStyle = tach > i + 1.5 ? (i > 4 ? '#ff5126' : color) : '#1a2431'
      g.fillRect(232 + i * 18, 48, 13, 12)
    }
  }
}
