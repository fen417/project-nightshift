// Ground-speed-dependent visible world diameter, in metres. Keep the old
// street-scale view for parking/maneuvering, then give the driver a useful
// preview rather than a fixed number of metres at motorway speed.
export const hudRadarRange = 275
export const dashRadarRange = 385
export const radarRange = (speed: number, base = hudRadarRange) =>
  base + Math.min(850, Math.max(0, (Number.isFinite(speed) ? speed : 0) - 8) * 10.5)

export class RadarZoom {
  private value: number
  private last?: number
  constructor(private readonly base = hudRadarRange) {
    this.value = base
  }
  update(speed: number, seconds: number) {
    const target = radarRange(speed, this.base)
    if (this.last === undefined || seconds < this.last) {
      // New race, resumed HUD or a restarted cinematic: initialize from
      // the visible vehicle, not the previous session's zoom.
      this.value = target
    } else {
      const dt = Math.min(0.25, seconds - this.last)
      // Zoom out promptly during acceleration. Brake into the corner with
      // the larger preview still visible; zooming in is deliberately slower.
      const tau = target > this.value ? 0.35 : 1.15
      this.value += (target - this.value) * (1 - Math.exp(-dt / tau))
      if (Math.abs(target - this.value) < 0.2) this.value = target
    }
    this.last = seconds
    return this.value
  }
}
