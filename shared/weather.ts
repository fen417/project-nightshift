export const weatherNames = ['Ясно', 'Облачно', 'Дождь', 'Ливень', 'Туман', 'Смена погоды']
const conditions = [
  [0, 0, 0, 0.06],
  [0.16, 0, 0.11, 0.78],
  [0.87, 0.52, 0.14, 0.61],
  [1, 1, 0.42, 0.86],
  [0.55, 0.06, 1, 0.72],
]
export class Weather {
  wet: number
  rain: number
  fog: number
  cloud: number
  constructor(public mode = 5) {
    ;[this.wet, this.rain, this.fog, this.cloud] = conditions[mode === 5 ? 2 : mode]
  }
  update(t: number, dt: number) {
    const [w, r, f, c] = conditions[this.mode === 5 ? [2, 1, 0, 4, 3][Math.floor(t / 42) % 5] : this.mode]
    const a = 1 - Math.exp(-dt * 0.21)
    this.wet += (w - this.wet) * a * 0.41
    this.rain += (r - this.rain) * a
    this.fog += (f - this.fog) * a
    this.cloud += (c - this.cloud) * a
  }
}
