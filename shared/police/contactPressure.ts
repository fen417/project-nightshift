// Broadcast beats use observed driving time, not wall time. Never reveal a hidden
// car, summon a unit into the street, move a body, or lift a contract's heat ceiling.
const beats = [
  { seconds: 20, heat: 14, label: 'Передача сектора' },
  { seconds: 46, heat: 20, label: 'Общий канал' },
  { seconds: 76, heat: 26, label: 'Красная линия' },
] as const
export class ContactPressure {
  fame = 0
  contact = 0
  index = 0
  reset() {
    this.contact = 0
    this.index = 0
  }
  get next() {
    const beat = beats[this.index]
    if (!beat) return
    const sooner = Math.min(4, Math.floor(this.fame / 100))
    return { ...beat, left: Math.max(0, Math.ceil(beat.seconds - sooner - this.contact)) }
  }
  step(dt: number, visible: boolean, kph: number) {
    if (!visible || kph < 50 || this.index === beats.length) return
    this.contact += dt
    const beat = beats[this.index]
    if (this.contact < beat.seconds - Math.min(4, Math.floor(this.fame / 100))) return
    this.index++
    return beat
  }
}
