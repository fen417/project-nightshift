import type { Lobby } from '../../shared/network'

type RaceRow = { done: boolean; failed: boolean; position: number }
export const outOfRace = (r?: RaceRow) => !!r && (r.done || r.failed)

// Local presentation only. Seat 0, the authoritative standings, and the
// network input owner never change, including when the camera follows an AI.
export class Spectator {
  readonly seats
  active = false
  target = -1
  count = 0
  private padMask = 0
  constructor(lobby: Lobby, order: readonly string[]) {
    this.seats = order.map((id) => {
      const n = lobby.racers.findIndex((d) => d.id === id)
      const d = lobby.racers[n]
      const name = 'name' in d && typeof d.name === 'string' ? d.name.trim() : ''
      return { model: d.model, label: name || (d.bot ? 'Бот' : 'Пилот') + ' ' + String(n + 1).padStart(2, '0') }
    })
  }
  update(rows: readonly RaceRow[]) {
    if (!outOfRace(rows[0])) return
    this.active = true
    let leader = -1
    this.count = 0
    for (let i = 1; i < rows.length; i++) {
      if (outOfRace(rows[i])) continue
      this.count++
      if (leader < 0 || rows[i].position < rows[leader].position) leader = i
    }
    if (this.target < 1 || !rows[this.target] || outOfRace(rows[this.target])) this.target = leader
  }
  cycle(rows: readonly RaceRow[], dir: -1 | 1) {
    this.update(rows)
    if (!this.active || this.count < 2) return
    // Stable seat order, even if two drivers trade track position mid-click.
    for (let n = 1; n < rows.length; n++) {
      const i = (this.target + n * dir + rows.length) % rows.length
      if (i > 0 && !outOfRace(rows[i])) {
        this.target = i
        return
      }
    }
  }
  pad(pad?: { readonly buttons: ReadonlyArray<Pick<GamepadButton, 'pressed'>> }, prime = false): -1 | 0 | 1 {
    const mask = Number(!!pad?.buttons[4]?.pressed) | (Number(!!pad?.buttons[5]?.pressed) << 1)
    const edge = mask & ~this.padMask
    this.padMask = mask
    return prime || mask === 3 ? 0 : edge === 1 ? -1 : edge === 2 ? 1 : 0
  }
}
