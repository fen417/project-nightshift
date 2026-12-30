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
  onDriveChange?: (input: Input) => void
  keys = new Set<string>()
  padActions = [false, false, false, false, false, false]
  touch = new Set<string>()
  // A tap can start and finish between render frames. Keep it until at least
  // one fixed simulation step has received it.
  private taps = new Set<string>()
  // Browser events keep their monotonic timestamps while a slow GPU is rendering. Replay the
  // signed duration across actual simulation ticks instead of making a 35ms tap one 10ms pulse.
  private readonly edges: { at: number; value: number }[] = []
  private timed = false
  private heldAtTick = 0
  private analogue = 0
  private padGas=0
  private padBrake=0
  private padButtons=0
  private switches(){
    return +this.active('right') | (+this.active('left') << 1)
      | (+this.active('gas') << 2) | (+this.active('brake') << 3)
      | (+this.active('hand') << 4) | (+this.active('nitro') << 5)
      | (+this.active('shiftUp') << 6) | (+this.active('shiftDown') << 7)
  }
  private record(at: number | undefined, was: number) {
    const value=this.switches()
    if (at === undefined || !Number.isFinite(at) || was === value) return
    if (at > 1e11) at = Math.min(performance.now(), Math.max(0, at - performance.timeOrigin))
    if(!this.timed)this.heldAtTick=was
    this.timed = true
    this.edges.push({ at: Math.max(this.edges.at(-1)?.at ?? at, at), value })
    if (this.edges.length > 128) this.heldAtTick = this.edges.shift()!.value
    // Sample held switches immediately without consuming taps or the timed
    // edges used by local physics. Preserve simultaneous gamepad input.
    if (this.onDriveChange && ((was ^ value) & 63)) {
      const raw = this.digitalTurn() + this.analogue
      this.onDriveChange({
        steer: clamp(raw * settings.sensitivity, -1, 1),
        turnIntent: deliberateTurn(raw),
        gas: value & 4 ? 1 : this.padGas,
        brake: value & 8 ? 1 : this.padBrake,
        hand: !!((value | this.padButtons) & 16),
        nitro: !!((value | this.padButtons) & 32),
      })
    }
  }
  steeringTick(input: Input, from: number, to: number): Input {
    if (!this.timed || to <= from) return input
    let t=from,area=0,gas=0,brake=0,pressed=0
    // Integrate analogue-capable channels. Boolean switches use occupied
    // ticks so even a press and release within one fixed step is delivered.
    for(;;){
      const e=this.edges[0]
      const next=e && e.at<to ? Math.max(t,e.at):to
      const span=next-t,mask=this.heldAtTick
      area+=((mask&1)-((mask>>1)&1))*span
      if(mask&4)gas+=span
      if(mask&8)brake+=span
      // Keep a rising edge, but do not round both ends of the same
      // boolean hold up to a full tick.
      if(span>0 && t <= (from+to)/2 && next > (from+to)/2)pressed|=mask
      if(!e || e.at>=to)break
      // Half-open ticks: a rise exactly at the end belongs to the next
      // tick. Keep even a sub-midpoint tap without extending its release.
      if(e.at>=from)pressed|=e.value&~mask
      this.heldAtTick=e.value
      this.edges.shift()
      t=next
    }
    const drag=input.shift!==undefined
    const raw=area/(to-from)+this.analogue
    const steer=clamp(raw*(drag?1:settings.sensitivity),-1,1)
    pressed|=this.padButtons
    const turnIntent=steer===input.steer?input.turnIntent:deliberateTurn(raw)
    return {steer,turnIntent,gas:Math.max(gas/(to-from),this.padGas),brake:Math.max(brake/(to-from),this.padBrake),
      hand:!!(pressed&16),...(drag?{shift:pressed&64?1:pressed&128?-1:0}:{nitro:!!(pressed&32)})}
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
    const was = this.digitalTurn(), switches=this.switches()
    this.taps.add(code)
    names.add(code)
    this.record(at, switches)
    const now = this.digitalTurn()
    if (now && now !== was) this.turnEdges |= now > 0 ? 1 : 2
  }
  release(code: string, touch = false, at?: number) {
    const was = this.switches()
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
    this.edges.length = 0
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
    this.padGas=pedal(7)
    this.padBrake=pedal(6)
    this.padButtons=(btn(0)>.5?16:0)|(btn(4)>.5?(drag?128:32):0)|(drag&&btn(5)>.5?64:0)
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
