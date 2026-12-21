import { settings, type Key } from './settings'
import { clamp } from '../shared/roads'
export const keyText = (key: Key) =>
  settings.keys[key].replace('Key', '').replace('Digit', '').replace('Arrow', '')
export class Controls {
  keys = new Set<string>()
  padActions = [false, false, false]
  touch = new Set<string>()
  gamepad() {
    return navigator.getGamepads?.().find((p) => p?.connected)
  }
  active(key: Key) {
    const arrow = (
      { left: 'ArrowLeft', right: 'ArrowRight', gas: 'ArrowUp', brake: 'ArrowDown' } as Partial<
        Record<Key, string>
      >
    )[key]
    return this.keys.has(settings.keys[key]) || (!!arrow && this.keys.has(arrow)) || this.touch.has(key)
  }
  clear() {
    this.keys.clear()
    this.touch.clear()
  }
  sample() {
    const pad = this.gamepad(),
      axis = pad?.axes[0] || 0
    const x = Math.sign(axis) * clamp((Math.abs(axis) - settings.dead) / (1 - settings.dead))
    const btn = (i: number) => pad?.buttons[i]?.value || 0
    return {
      steer: clamp((+this.active('right') - +this.active('left') + x) * settings.sensitivity, -1, 1),
      gas: Math.max(+this.active('gas'), btn(7)),
      brake: Math.max(+this.active('brake'), btn(6)),
      hand: this.active('hand') || !!btn(0),
    }
  }
}
