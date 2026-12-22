import { settings, type Key } from './settings'
import { clamp } from '../shared/roads'
export const keyText = (key: Key) =>
  settings.keys[key].replace('Key', '').replace('Digit', '').replace('Arrow', '')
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
  }
  sample() {
    const pad = this.gamepad()
    const x = axisValue(pad?.axes[0] || 0, settings.dead)
    const btn = (i: number) => clamp(pad?.buttons[i]?.value || 0)
    const pedal = (i: number) => clamp((btn(i) - 0.035) / 0.965)
    return {
      steer: clamp((+this.active('right') - +this.active('left') + x) * settings.sensitivity, -1, 1),
      gas: Math.max(+this.active('gas'), pedal(7)),
      brake: Math.max(+this.active('brake'), pedal(6)),
      hand: this.active('hand') || btn(0) > 0.5,
    }
  }
}
