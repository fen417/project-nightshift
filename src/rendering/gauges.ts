import { oriaDials } from './oriaDisplays'
import { ionDials } from './ionDisplays'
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
  kaddy: '#f4f1e8',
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
  style: 'standard' | 'ice' | 'blue' | 'velis' = 'standard',
) {
  const mint = style === 'ice',
    blue = style === 'blue'
  const ink = mint ? '#173339' : blue ? '#a2bfff' : style === 'velis' ? '#fff2d9' : '#eff9ff'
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
  ring(r + 3, 3, style === 'velis' ? '#ddbd91' : '#9ba8b7', Math.PI * 1.07, Math.PI * 1.73)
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
// Three overlapping Optitron-style wells. The third dial reads the actual
// boost reservoir rather than implying that the game simulates fuel consumption.
function vertoDials(g: Screen, car: Car, gear: string, speed: number, parked: boolean) {
  const white = '#ebf3f0',
    red = '#ff543b'
  function well(x: number, y: number, r: number, value: number, max: number, step: number, unit: string) {
    const fuel = unit === 'N₂O',
      rpm = x < 200
    const circle = (radius: number, color: string, size = 0, a = 0, b = Math.PI * 2) => {
      g.beginPath()
      g.arc(x, y, radius, a, b)
      if (size) {
        g.lineWidth = size
        g.strokeStyle = color
        g.stroke()
      } else {
        g.fillStyle = color
        g.fill()
      }
    }
    circle(r + 3, '#090c10')
    circle(r, '#617181', 3.5)
    circle(r - 3, '#becbd1', 1.5, Math.PI * 1.03, Math.PI * 1.91)
    circle(r - 6, '#39474b', 3)
    const num = max / step,
      ticks = fuel ? 16 : num * (rpm ? 5 : 4)
    // The speed scale leaves a wider gap below the needle for the LCD.
    const arc = (i: number) => Math.PI * (fuel ? 1.19 + 0.62 * i : rpm ? 0.725 + 1.55 * i : 0.78 + 1.44 * i)
    circle(r - 9, '#e8f1ea', 2, arc(0), arc(1))
    if (rpm) circle(r - 13, red, 7, arc(0.813), arc(1))
    if (fuel) circle(r - 13, red, 5, arc(0), arc(0.144))
    const needle = (angle: number, a: number, b: number, c: string, width: number) => {
      const dx = Math.cos(angle),
        dy = Math.sin(angle)
      g.beginPath()
      g.moveTo(x + a * dx, y + a * dy)
      g.lineTo(x + b * dx, y + b * dy)
      g.lineWidth = width
      g.strokeStyle = c
      g.stroke()
    }
    g.font = '600 ' + (rpm ? 15 : 16) + 'px Arial'
    for (let i = 0; i <= ticks; i++) {
      const t = i / ticks,
        angle = arc(t)
      const major = i % (ticks / num) === 0,
        color = rpm && t > 0.81 ? red : white
      needle(angle, r - 9, r - (major ? 20 : 14), color, major ? 3 : 1.2)
      if (major) {
        const label = fuel ? ['E', '', '½', '', 'F'][i / 4] : String(Math.round(max * t))
        g.fillStyle = color
        const end = fuel && (i === 0 || i === ticks)
        g.fillText(label, x + (r - 31) * Math.cos(angle), y + (end ? 17 : 5) + (r - 31) * Math.sin(angle))
      }
    }
    g.fillStyle = fuel && car.nitroActive ? '#4ff7dc' : white
    g.font = fuel ? 'bold 18px Arial' : 'bold 12px Arial'
    g.fillText(unit, x, y + (fuel ? 29 : rpm ? r * 0.364 : -27))
    needle(arc(Math.min(1, Math.max(0, value / max))), -12, r - 12, red, 4)
    circle(9, '#c2cacf')
    circle(6, '#23272b')
    circle(2, red)
  }
  well(94, 139, 79, parked ? 0 : car.rpm / 1000, 8, 1, '×1000')
  well(474, 139, 79, car.nitroCharge ?? 1, 1, 0.25, 'N₂O')
  well(284, 124, 111, speed, Math.max(240, Math.ceil(car.spec.max / 40) * 40), 20, 'km/h')
  g.fillStyle = '#122935'
  // The speed readout stays above the steering boss with the seat lowered.
  g.fillRect(238, 145, 92, 33)
  g.fillStyle = '#cde9f3'
  g.font = 'bold 26px monospace'
  g.fillText(gear, 252, 170)
  g.fillRect(266, 148, 2, 27)
  g.fillText(String(speed), 299, 170)
  g.fillStyle = '#f0a335'
  g.font = 'bold 12px Arial'
  if (!parked && car.abs) g.fillText('ABS', 448, 187)
  if (!parked && car.tcs) g.fillText('TRC', 495, 187)
  const signal = car.turnSignal?.lit
  if (!parked && signal) {
    const x = 284 + signal * 122
    g.fillStyle = '#61ed91'
    g.beginPath()
    g.moveTo(x + signal * 12, 39)
    g.lineTo(x, 29)
    g.lineTo(x, 49)
    g.fill()
    g.fillRect(x - signal * 12, 34, signal * 13, 10)
  }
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
// Sora R's single wide binnacle. Leave the top corners free for the
// indicators and keep the speed clear of the wheel rim in cockpit view.
function soraDials(g: Screen, car: Car, gear: string, speed: number, parked: boolean) {
  const mint = illumination.coupe,
    white = '#edf5fa',
    hot = '#ff4937'
  const rpm = parked ? 0 : Math.max(0, Math.min(8, car.rpm / 1000))
  const level = Math.max(0, Math.min(1, car.nitroCharge))
  const label = (value: string, x: number, y: number, size: number, color: string) => {
    g.font = 'italic 900 ' + size + 'px Arial'
    g.fillStyle = color
    g.fillText(value, x, y)
  }
  const bar = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + w, y)
    g.lineTo(x + w - 0.3 * h, y + h)
    g.lineTo(x - 0.3 * h, y + h)
    g.fill()
  }
  // Forty segments, one every 200 rpm. The last group lights red
  // as the Sora approaches the automatic upshift at 6900 rpm.
  for (let i = 0; i < 40; i++) {
    const x = 86 + i * 10.1,
      y = 50 + Math.max(0, 11 - i) ** 2 * 0.26
    const lit = i < rpm * 5
    bar(x, y, 8.2, 19, lit ? (i >= 34 ? hot : mint) : i >= 34 ? '#6d282d' : '#24384a')
    if (i % 5 === 0) label(String(i / 5), x + 4, y - 7, 24, i >= 35 ? hot : white)
  }
  label('8', 488, 43, 24, hot)
  label('GEAR', 109, 119, 21, mint)
  label(gear, 108, 194, 83, rpm >= 6.9 ? hot : white)
  label(String(speed), 278, 188, 117, white)
  label('km/h', 282, 222, 28, mint)
  label('N₂O', 454, 119, 23, car.nitroActive ? white : mint)
  label(String(Math.round(100 * level)) + '%', 451, 169, 40, white)
  for (let i = 0; i < 10; i++)
    bar(406 + 10 * i, 183, 8, 14, i < level * 10 ? (car.nitroActive ? white : mint) : '#24384a')
  for (const s of [-1, 1]) {
    const x = 284 + s * 124
    bar(x, 103, 3, 84, '#435260')
    if (car.turnSignal?.lit !== s) continue
    g.fillStyle = '#63ffa1'
    g.beginPath()
    g.moveTo(284 + s * 258, 119)
    g.lineTo(284 + s * 236, 100)
    g.lineTo(284 + s * 236, 138)
    g.fill()
  }
}

export function gauges(g: Screen, c: Car, parked = false) {
  const shape = c.spec.shape,
    color = illumination[shape]
  const speed = Math.round(c.groundSpeed * 3.6),
    tach = c.rpm / 1000
  const gear = parked
    ? shape === 'yarix' || shape === 'volf' || shape === 'verto'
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
  } else if (shape === 'coupe') {
    soraDials(g, c, gear, speed, parked)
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
    vertoDials(g, c, gear, speed, parked)
  } else if (shape === 'gt') {
    g.fillStyle = '#0e0c15'
    g.fillRect(0, 0, 568, 256)
    dial(g, 122, 128, 101, parked ? 0 : tach, 8, 1, color, true, '', 'velis')
    dial(g, 446, 128, 101, speed, 320, 40, color, false, 'km/h', 'velis')
    for (const y of [52, 209]) {
      g.beginPath()
      g.moveTo(225, y)
      g.quadraticCurveTo(284, y + (y < 100 ? -13 : 13), 343, y)
      g.strokeStyle = color
      g.lineWidth = 3
      g.stroke()
    }
    g.fillStyle = '#fff2dc'
    g.font = 'bold 57px monospace'
    g.fillText(String(speed), 284, 115, 107)
    g.fillStyle = '#e1cfb6'
    g.font = 'bold 18px Arial'
    g.fillText('KM/H', 284, 141)
    g.fillStyle = !parked && tach > 6.5 ? '#ff5037' : color
    g.font = 'bold 40px monospace'
    g.fillText(gear, 284, 188)
  } else if (shape === 'sedan') {
    oriaDials(g, c, gear, speed, parked)
  } else if (shape === 'sport') {
    ionDials(g, c, gear, speed, parked)
  } else if (shape === 'hatch') {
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
