import { speedBench } from './speedBench'
import { models } from '../../shared/catalog'

// Actual dry, stock, Balanced 0–80 times and 80–stop distances. Reproduce:
// node --import tsx scripts/starter-bench.ts. Verified against Rapier in tests.
export const stockBench: readonly (readonly [number, number])[] = [
  [3.6, 21.1],
  [4.1, 22],
  [3.8, 21.7],
  [2.9, 20.4],
  [3, 22.9],
  [3, 18.7],
  [2.1, 18],
  [8.3, 25.8],
  [7.5, 24.1],
  [7, 23.4],
  [7.9, 23.5],
]
const fmt = (n: number, digits = 0) =>
  n.toLocaleString('ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits })
export function starterMetrics(id: number, choices: readonly number[]) {
  const m = models[id],
    [accel, stop] = stockBench[id]
  const percent = (value: number, best: number, lower = false) =>
    Math.min(100, Math.round(100 * (lower ? best / value : value / best)))
  return [
    {
      label: 'Разгон · 0–80 км/ч',
      value: fmt(accel, 1) + ' с',
      pct: percent(accel, Math.min(...choices.map((i) => stockBench[i][0])), true),
    },
    {
      label: 'Скорость · стенд',
      value: fmt(speedBench[id][0]) + ' км/ч',
      pct: percent(speedBench[id][0], Math.max(...choices.map((i) => speedBench[i][0]))),
    },
    {
      label: 'Управляемость · сцепление',
      value: fmt(m.grip, 2) + ' ×',
      pct: percent(m.grip, Math.max(...choices.map((i) => models[i].grip))),
    },
    {
      label: 'Торможение с 80 км/ч',
      value: fmt(stop, 1) + ' м',
      pct: percent(stop, Math.min(...choices.map((i) => stockBench[i][1])), true),
    },
  ]
}
