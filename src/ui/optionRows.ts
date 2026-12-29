import { settings, type Settings } from '../settings'
import type { GraphicsRecipe, GraphicControl } from '../graphicsProfile'
import { icon } from './icons'

type Option = keyof Settings | GraphicControl
type OfType<S, T> = { [K in keyof S]: S[K] extends T ? K : never }[keyof S]

function attribute(key: Option) {
  return key in settings ? `data-opt="${key}"` : `data-detail="${key}"`
}

export function select(
  key: OfType<Settings, number | string> | Exclude<OfType<GraphicsRecipe, number>, 'base'>,
  title: string,
  labels: string[],
  selected: number | string,
) {
  const options = labels.map((label, i) => {
    const value = key === 'mode' ? label : i
    return `<option value="${value}" ${value === selected ? 'selected' : ''}>${label}</option>`
  })
  return `<label class="option-row"><span>${title}</span><span class="option-pick"><select ${attribute(key)}>${options.join('')}</select>${icon('go')}</span></label>`
}

export function toggle(
  key: OfType<Settings, boolean> | OfType<GraphicsRecipe, boolean>,
  title: string,
  checked: boolean,
) {
  return `<label class="option-row"><span>${title}</span><input type="checkbox" ${attribute(key)} ${checked ? 'checked' : ''}></label>`
}

function format(value: number, unit: string) {
  return unit === 'volume' ? Math.round(value * 100) + '%' : String(value).replace('.', ',') + unit
}

export function slider(
  key: OfType<Settings, number>,
  title: string,
  min = 0,
  max = 1,
  step = 0.05,
  unit = '',
) {
  const value = settings[key]
  return `<label class="option-row"><span>${title}</span>
    <input type="range" data-opt="${key}" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${unit}">
    <output>${format(value, unit)}</output></label>`
}

export function updateSlider(input: HTMLInputElement) {
  if (input.type === 'range' && input.nextElementSibling instanceof HTMLOutputElement)
    input.nextElementSibling.value = format(input.valueAsNumber, input.dataset.unit ?? '')
}
