// Intent is measured after the input dead zone, but before steering sensitivity,
// assistance, lane keeping or the speed-dependent front-wheel angle.
export type TurnSide = -1 | 0 | 1
export const validTurnSide = (x: unknown): x is TurnSide => x === -1 || x === 0 || x === 1
export const deliberateTurn = (x: number): TurnSide => (x >= 0.68 ? 1 : x <= -0.68 ? -1 : 0)
// One tick per 10 ms physics step. Releasing or reversing clears even the
// pending time. The first flash starts at the threshold, not an unrelated clock phase.
export class HumanTurnSignal {
  lit: TurnSide = 0
  private holding: TurnSide = 0
  private ticks = 0
  reset() {
    this.lit = this.holding = 0
    this.ticks = 0
  }
  tick(control: { steer: number; turnIntent?: TurnSide }) {
    const side = control.turnIntent ?? deliberateTurn(control.steer)
    if (side === 0) {
      this.reset()
      return
    }
    if (side !== this.holding) this.ticks = 0
    this.holding = side
    ++this.ticks
    this.lit = this.ticks >= 120 && (this.ticks - 120) % 70 < 35 ? side : 0
  }
}
