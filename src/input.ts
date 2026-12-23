import type { Input } from '../shared/physics'
import { deliberateTurn, type TurnSide } from '../shared/vehicle/turnSignal'
import { settings, type Key } from './settings'
import { clamp } from '../shared/roads'
export const keyText = (key: Key) =>
  settings.keys[key]
    .replace('ShiftLeft', 'L Shift')
    .replace('ShiftRight', 'R Shift')
    .replace('Key', '')
    .replace('Digit', '')
    .replace('Arrow', '')
const arrows: Partial<Record<Key, string>> = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  gas: 'ArrowUp',
  brake: 'ArrowDown',
}

export function currentPad() {
  try {
    return navigator.getGamepads?.().find((p) => p?.connected) ?? undefined
  } catch {
    return undefined
  }
}
export function axisValue(v: number, zone: number) {
  if (!Number.isFinite(v)) return 0
  const x = clamp((Math.abs(v) - zone) / (1 - zone))
  return Math.sign(v) * x * (0.78 + 0.22 * x)
}
export class Controls {
  keys = new Set<string>()
  padActions = [false, false, false, false, false, false]
  touch = new Set<string>()
  // A tap can start and finish between render frames. Keep it until at least
  // one fixed simulation step has received it.
  private taps = new Set<string>()
  // Browser events keep their monotonic timestamps while a slow GPU is rendering. Replay the
  // signed duration across actual simulation ticks instead of making a 35ms tap one 10ms pulse.
  private steeringEdges: { at: number; value: number }[] = []
  private timed = false
  private heldAtTick = 0
  private analogue = 0
  private record(at: number | undefined, was: number) {
    const value = this.digitalTurn()
    if (at === undefined || !Number.isFinite(at) || was === value) return
    // Historical DOM implementations used an epoch timestamp instead of a performance timestamp.
    if (at > 1e11) at = Math.min(performance.now(), Math.max(0, at - performance.timeOrigin))
    this.timed = true
    const edges = this.steeringEdges
    edges.push({ at: Math.max(edges.at(-1)?.at ?? at, at), value })
    if (edges.length > 64) this.heldAtTick = edges.shift()!.value
  }
  steeringTick(input: Input, from: number, to: number): Input {
    if (!this.timed || to <= from) return input
    let t = from,
      area = 0
    const edges = this.steeringEdges
    while (edges.length && edges[0].at <= to) {
      const e = edges.shift()!,
        next = Math.max(t, e.at)
      area += this.heldAtTick * (next - t)
      this.heldAtTick = e.value
      t = next
    }
    const digital = (area + this.heldAtTick * (to - t)) / (to - from)
    const raw = digital + this.analogue
    const steer = clamp(raw * settings.sensitivity, -1, 1)
    // Lamp intent is not touch sensitivity and not a synthetic increase in steering.
    if (steer === input.steer) return input
    const turn = deliberateTurn(raw)
    return { ...input, steer, turnIntent: turn }
  }
  private turnEdges = 0
  private committedTurn: TurnSide = 0
  private sampledTurn: TurnSide = 0
  private digitalTurn() {
    return +this.active('right') - +this.active('left')
  }
  press(code: string, touch = false, at?: number) {
    const names = touch ? this.touch : this.keys
    if (names.has(code)) return
    const was = this.digitalTurn()
    this.taps.add(code)
    names.add(code)
    this.record(at, was)
    const now = this.digitalTurn()
    if (now && now !== was) this.turnEdges |= now > 0 ? 1 : 2
  }
  release(code: string, touch = false, at?: number) {
    const was = this.digitalTurn()
    ;(touch ? this.touch : this.keys).delete(code)
    this.record(at, was)
  }
  consumed() {
    const hadTaps = this.taps.size > 0
    this.committedTurn = this.sampledTurn
    this.turnEdges = 0
    this.taps.clear()
    return hadTaps
  }
  gamepad = currentPad
  active(key: Key) {
    if (this.keys.has(settings.keys[key]) || this.touch.has(key)) return true
    const alternate = arrows[key]
    if (alternate && this.keys.has(alternate) && !Object.values(settings.keys).includes(alternate))
      return true
    return key === 'look' && !!this.gamepad()?.buttons[2]?.pressed
  }
  clear() {
    this.steeringEdges.length = 0
    this.timed = false
    this.heldAtTick = 0
    this.keys.clear()
    this.touch.clear()
    this.sampledTurn = 0
    this.consumed()
  }
  sample(drag = false): Input {
    const pad = this.gamepad()
    const x = (this.analogue = axisValue(pad?.axes[0] || 0, settings.dead))
    const btn = (i: number) => clamp(pad?.buttons[i]?.value || 0)
    const pedal = (i: number) => clamp((btn(i) - 0.035) / 0.965)
    const pressed = (key: Key) =>
      this.active(key) ||
      this.taps.has(key) ||
      this.taps.has(settings.keys[key]) ||
      (!!arrows[key] && this.taps.has(arrows[key]!) && !Object.values(settings.keys).includes(arrows[key]!))
    const shift: 1 | 0 | -1 =
      pressed('shiftUp') || btn(5) > 0.5 ? 1 : pressed('shiftDown') || btn(4) > 0.5 ? -1 : 0
    const steer = clamp((+pressed('right') - +pressed('left') + x) * (drag ? 1 : settings.sensitivity), -1, 1)
    this.sampledTurn = deliberateTurn(this.digitalTurn() + x)
    // A release + re-press can fall entirely between frames. Preserve one
    // neutral tick rather than adding two separate presses into a long hold.
    const side = this.sampledTurn
    const restart =
      side && side === this.committedTurn && deliberateTurn(x) !== side && this.turnEdges & (side > 0 ? 1 : 2)
    const turn = restart ? 0 : side
    return {
      // A latched tap is a useful one-tick impulse, but is not a held switch.
      ...(turn !== deliberateTurn(steer) ? { turnIntent: turn } : {}),
      ...(drag ? { shift } : pressed('nitro') || btn(4) > 0.5 ? { nitro: true } : {}),
      steer,
      gas: Math.max(+pressed('gas'), pedal(7)),
      brake: Math.max(+pressed('brake'), pedal(6)),
      hand: pressed('hand') || btn(0) > 0.5,
    }
  }
}
