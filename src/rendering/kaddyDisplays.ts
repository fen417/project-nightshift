import type { Car } from '../../shared/physics'

type Screen = CanvasRenderingContext2D
const pi = Math.PI
const white = '#f5f4ec'
const red = '#ff193b'

function disc(g: Screen, x: number, y: number, r: number, fill: string) {
  g.fillStyle = fill
  g.beginPath()
  g.arc(x, y, r, 0, 2 * pi)
  g.fill()
}
function needle(g: Screen, x: number, y: number, a: number, r: number, hub: number) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.fillStyle = red
  g.beginPath()
  g.moveTo(-hub * 1.2, -hub * 0.245)
  g.lineTo(r, -0.8)
  g.lineTo(r, 0.8)
  g.lineTo(-hub * 1.2, hub * 0.245)
  g.fill()
  disc(g, 0, 0, hub, '#c8c9c6')
  disc(g, 0, 0, hub - 1.7, '#373940')
  disc(g, 0, 0, hub - 3.1, '#121418')
  g.restore()
}

// Inset coolant and fuel faces occupy the gap below each main sweep.
function secondary(g: Screen, x: number, fuel: boolean, parked: boolean) {
  const y = 192
  disc(g, x, y, 35, '#a7abaf')
  disc(g, x, y, 33, '#0d1013')
  for (let i = 0; i <= 12; i++) {
    g.save()
    g.translate(x, y)
    g.rotate((i / 12 - 1) * pi)
    g.fillStyle = (fuel ? i < 2 : i > 10) ? red : white
    g.fillRect(26, -0.8, i % 3 ? 3 : 6, 1.6)
    g.restore()
  }
  g.fillStyle = white
  g.font = 'bold 10px Arial'
  g.fillText(fuel ? '0' : '50', x - 23, y + 11)
  g.fillText(fuel ? '1' : '130', x + 22, y + 11)
  g.fillText(fuel ? '½' : '90', x, y - 15)
  g.font = '10px Arial'
  g.fillText(fuel ? '▣' : '°C', x, y + 20)
  needle(g, x, y, pi * (parked ? -1 : fuel ? -0.33 : -0.5), 28, 5)
}

function dial(g: Screen, x: number, tach: boolean, value: number, parked: boolean) {
  const y = 128,
    limit = tach ? 6000 : 240,
    ticks = tach ? 30 : 48
  const angle = (t: number) => pi * (0.762 + 1.476 * t)
  disc(g, x, y, 109, '#656970')
  disc(g, x, y, 107.7, '#e6e9e9')
  disc(g, x, y, 105.7, '#333843')
  disc(g, x, y, 102.7, '#0b0d11')
  for (let i = 0; i <= ticks; i++) {
    const major = i % (tach ? 5 : 4) === 0
    const a = angle(i / ticks)
    const hot = tach && i >= 24
    g.save()
    g.translate(x, y)
    g.rotate(a)
    g.fillStyle = hot ? red : white
    const length = major ? 12 : i % 2 ? 4 : 6
    g.fillRect(101 - length, major ? -1.4 : -0.75, length, major ? 2.8 : 1.5)
    if (hot) {
      g.fillStyle = '#c7192e'
      g.fillRect(95, -4, 5, 8)
    }
    g.restore()
    if (major) {
      g.font = 'bold 14px Arial'
      g.fillStyle = white
      g.fillText(
        String(Math.round((i / ticks) * (tach ? 6 : 240))),
        x + 78 * Math.cos(a),
        y + 78 * Math.sin(a) + 5,
      )
    }
  }
  g.font = '12px Arial'
  g.fillStyle = '#efefef'
  g.fillText(tach ? '1/min ×1000' : 'km/h', x, y - 34)
  secondary(g, x, !tach, parked)
  needle(g, x, y, angle(Math.max(0, Math.min(1, value / limit))), 97, 13)
}

function information(g: Screen, car: Car, speed: number, parked: boolean, time: string) {
  const gear = parked
    ? 'P'
    : car.gear < 0
      ? 'R'
      : !car.gear
        ? 'N'
        : (car.gearbox.manual ? 'M' : 'D') + car.gear
  g.fillStyle = '#25282b'
  g.fillRect(230, 36, 108, 185)
  g.fillStyle = '#111519'
  g.fillRect(233, 39, 102, 179)
  g.fillStyle = white
  g.font = 'bold 17px Arial'
  g.fillText(time, 271, 59)
  g.fillText(gear, 313, 59)
  for (const y of [67, 165, 191]) g.fillRect(238, y, 92, 1)
  g.font = '14px Arial'
  g.fillText(parked ? 'Запас хода' : 'Скорость', 284, 88)
  g.font = 'bold 33px Arial'
  g.fillText(parked ? '250' : String(speed), 284, 129)
  g.font = '15px Arial'
  g.fillText(parked ? 'км' : 'км/ч', 284, 151)
  g.fillText(parked ? '+4.5 °C' : String(Math.round(car.rpm)) + ' rpm', 284, 183)
  g.font = 'bold 13px Arial'
  g.fillText('VOLF    1.6 D', 284, 209)
  for (const s of [-1, 1]) {
    const x = 284 + s * 32
    g.fillStyle = car.turnSignal?.lit === s ? '#51f991' : '#17241e'
    g.fillRect(x - s * 9, 18, s * 16, 6)
    g.beginPath()
    g.moveTo(x + s * 14, 21)
    g.lineTo(x + s * 4, 12)
    g.lineTo(x + s * 4, 30)
    g.fill()
  }
}

// Garage artwork follows the photographed BT-Audio screen. On the road
// only the active playlist metadata goes to the centre display.
function media(g: Screen, title: string, parked: boolean, time: string) {
  g.save()
  g.beginPath()
  g.rect(568, 0, 456, 256)
  g.clip()
  const shade = g.createLinearGradient(587, 251, 991, 0)
  shade.addColorStop(0, '#4f3636')
  shade.addColorStop(0.43, '#261e2b')
  shade.addColorStop(1, '#162644')
  g.fillStyle = shade
  g.fillRect(568, 0, 456, 256)
  for (const [radius, width, color] of [
    [208, 9, '#922839'],
    [208, 3, '#ff5c66'],
    [184, 14, '#72203c'],
    [181, 6, '#c62346'],
    [174, 2, '#ff7583'],
  ] as const) {
    g.strokeStyle = color
    g.lineWidth = width
    g.beginPath()
    const inset = radius < 200 ? 0.229 : -0.04
    g.arc(796, 193, radius, (1 + inset) * pi, (2 - inset) * pi)
    g.stroke()
  }
  g.fillStyle = white
  g.font = 'bold 21px Arial'
  g.fillText(time, 978, 30)
  g.font = 'bold 23px Arial'
  g.fillText(parked ? 'Неизвестно' : 'NIGHTSHIFT', 796, 84)
  g.font = 'bold 31px Arial'
  g.fillText(parked ? 'Mr.Kitty-After Dark' : title || 'LIORA FM', 796, 138, 369)
  g.font = 'bold 20px Arial'
  g.fillText('Music', 796, 187)
  g.fillText(parked ? '1:53' : '◀◀', 661, 189)
  g.fillText(parked ? '-2:19' : '▶▶', 933, 189)
  g.fillStyle = '#121622'
  g.fillRect(568, 205, 456, 51)
  g.fillStyle = '#e89486'
  g.fillRect(568, 205, 456, 2)
  for (const x of [576, 879]) {
    g.fillStyle = '#e56964'
    g.fillRect(x, 210, 136, 39)
    g.fillStyle = '#a59077'
    g.fillRect(x + 3, 213, 130, 33)
  }
  g.fillStyle = white
  g.font = 'bold 24px Arial'
  g.fillText(parked || title ? 'BT-Audio' : 'FM', 796, 237)
  g.restore()
}

export function kaddyDisplays(g: Screen, car: Car, parked: boolean, t: number, title: string) {
  const minutes = 747 + (parked ? 0 : Math.floor(t / 60))
  const time =
    String(Math.floor(minutes / 60) % 24).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
  const speed = Math.round(3.6 * car.groundSpeed)
  g.fillStyle = '#080a0d'
  g.fillRect(0, 0, 568, 256)
  g.textAlign = 'center'
  dial(g, 116, true, parked ? 0 : car.rpm, parked)
  dial(g, 452, false, speed, parked)
  information(g, car, speed, parked, time)
  media(g, title, parked, time)
}
