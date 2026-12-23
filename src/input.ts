import type { Input } from '../shared/physics'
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
  return Math.sign(v) * x * (0.7 + 0.3 * x)
}
export class Controls {
  keys = new Set<string>()
  padActions = [false, false, false, false, false, false]
  touch = new Set<string>()
  // A tap can start and finish between render frames. Keep it until at least
  // one fixed simulation step has received it.
  private taps = new Set<string>()
  press(code: string, touch = false) {
    const names = touch ? this.touch : this.keys
    if (!names.has(code)) this.taps.add(code)
    names.add(code)
  }
  consumed() {
    const hadTaps = this.taps.size > 0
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
    this.keys.clear()
    this.touch.clear()
    this.consumed()
  }
  sample(drag = false): Input {
    const pad = this.gamepad()
    const x = axisValue(pad?.axes[0] || 0, settings.dead)
    const btn = (i: number) => clamp(pad?.buttons[i]?.value || 0)
    const pedal = (i: number) => clamp((btn(i) - 0.035) / 0.965)
    const pressed = (key: Key) =>
      this.active(key) ||
      this.taps.has(key) ||
      this.taps.has(settings.keys[key]) ||
      (!!arrows[key] && this.taps.has(arrows[key]!) && !Object.values(settings.keys).includes(arrows[key]!))
    const shift: 1 | 0 | -1 =
      pressed('shiftUp') || btn(5) > 0.5 ? 1 : pressed('shiftDown') || btn(4) > 0.5 ? -1 : 0
    return {
      ...(drag ? { shift } : pressed('nitro') || btn(4) > 0.5 ? { nitro: true } : {}),
      steer: clamp((+pressed('right') - +pressed('left') + x) * (drag ? 1 : settings.sensitivity), -1, 1),
      gas: Math.max(+pressed('gas'), pedal(7)),
      brake: Math.max(+pressed('brake'), pedal(6)),
      hand: pressed('hand') || btn(0) > 0.5,
    }
  }
}
