import type { Car } from '../../shared/physics'
import { character } from '../../shared/vehicle/character'

type Screen = CanvasRenderingContext2D
const white = '#f0f5fa',
  red = '#ff433b'
const shift = character.sedan.motor.shiftRpm
const angle = (ratio: number) => Math.PI * (0.75 + Math.min(1, Math.max(0, ratio)) * 1.5)

function instrument(g: Screen, x: number, value: number, limit: number, tach: boolean) {
  g.save()
  g.translate(x, 128)
  const dial = g.createRadialGradient(0, 0, 16, 0, 0, 108)
  dial.addColorStop(0, '#24242c')
  dial.addColorStop(0.71, '#0c1017')
  dial.addColorStop(1, '#1c2735')
  g.fillStyle = dial
  g.beginPath()
  g.arc(0, 0, 108, 0, 2 * Math.PI)
  g.fill()
  g.lineWidth = 2
  g.strokeStyle = '#bbbdc1'
  g.stroke()
  const marks = tach ? 8 : limit / 20
  const ticks = tach ? 5 : 4
  g.font = 'bold 17px Arial'
  for (let i = 0; i <= marks * ticks; i++) {
    const t = i / (marks * ticks),
      a = angle(t)
    const long = i % ticks === 0
    const warning = tach && t * limit >= shift
    const color = warning ? red : white
    const c = Math.cos(a),
      s = Math.sin(a)
    const r = long ? 86 : 96
    g.strokeStyle = color
    g.lineWidth = long ? 3.3 : 1.7
    g.beginPath()
    g.moveTo(r * c, r * s)
    g.lineTo(103 * c, 103 * s)
    g.stroke()
    if (!long || (!tach && (i / ticks) % 2)) continue
    g.fillStyle = color
    g.fillText(String(Math.round((t * limit) / (tach ? 1000 : 1))), 71 * c, 71 * s)
  }
  if (tach) {
    g.strokeStyle = red
    g.lineWidth = 6
    g.beginPath()
    g.arc(0, 0, 101, angle(shift / limit), angle(1))
    g.stroke()
  }
  g.font = 'bold 13px Arial'
  g.fillStyle = '#ccd3dd'
  g.fillText(tach ? '×1000 RPM' : 'KM/H', 0, 55)
  g.rotate(angle(value / limit))
  g.fillStyle = red
  g.beginPath()
  g.moveTo(-18, -3.8)
  g.lineTo(100, -1.3)
  g.lineTo(100, 1.3)
  g.lineTo(-18, 3.8)
  g.fill()
  g.fillStyle = '#181a22'
  g.beginPath()
  g.arc(0, 0, 10.2, 0, 2 * Math.PI)
  g.fill()
  g.strokeStyle = '#abadb2'
  g.lineWidth = 2.2
  g.stroke()
  g.restore()
}

export function oriaDials(g: Screen, car: Car, gear: string, speed: number, parked: boolean) {
  g.save()
  g.fillStyle = '#070911'
  g.fillRect(0, 0, 568, 256)
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  instrument(g, 117, parked ? 0 : speed, Math.ceil(car.spec.max / 40) * 40, false)
  instrument(g, 451, parked ? 0 : car.rpm, 8000, true)
  g.fillStyle = '#101927'
  g.fillRect(234, 49, 100, 144)
  g.fillStyle = white
  g.font = 'bold 48px Arial'
  g.fillText(parked ? '0' : String(speed), 284, 84, 94)
  g.font = 'bold 15px Arial'
  g.fillStyle = '#bfd7f5'
  g.fillText('KM/H', 284, 118)
  g.fillRect(248, 134, 72, 1.5)
  g.fillStyle = !parked && car.rpm >= shift ? red : white
  g.font = 'bold 35px Arial'
  g.fillText(gear, 284, 164)
  const turn = car.turnSignal?.lit
  if (turn && !parked) {
    g.fillStyle = '#7fffbc'
    const x = 284 + 29 * turn
    g.fillRect(x - turn * 15, 30, turn * 15, 11)
    g.beginPath()
    g.moveTo(x + turn * 14, 35.5)
    g.lineTo(x, 22)
    g.lineTo(x, 49)
    g.fill()
  }
  g.restore()
}

// Reuse the dashboard's real navigation canvas. Match the source crop to
// the physical screen (2:1), keeping the car below centre as on the HUD.
export function oriaNavigation(g: Screen, map: HTMLCanvasElement, track: string, parked: boolean) {
  g.save()
  g.translate(569, 0)
  const fill = g.createLinearGradient(0, 0, 431, 198)
  fill.addColorStop(0, '#122e52')
  fill.addColorStop(1, '#061427')
  g.fillStyle = fill
  g.fillRect(0, 0, 455, 256)
  g.drawImage(map, 0, 82, 256, 128, 0, 0, 455, 256)
  const shadow = g.createLinearGradient(0, 0, 0, 59)
  shadow.addColorStop(0, '#040c19df')
  shadow.addColorStop(1, '#04122800')
  g.fillStyle = shadow
  g.fillRect(0, 0, 455, 59)
  g.fillStyle = white
  g.font = 'italic bold 22px Arial'
  g.textAlign = 'right'
  g.fillText('L I O R A', 434, 35)
  if (!parked && track) {
    g.textAlign = 'left'
    g.fillStyle = '#cee7ff'
    g.font = 'bold 18px Arial'
    g.fillText(track.toUpperCase(), 17, 33, 286)
  }
  g.restore()
}
