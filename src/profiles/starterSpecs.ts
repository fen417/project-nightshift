import { speedBench } from './speedBench'
import { models } from '../../shared/catalog'

// Actual dry, stock, Balanced 0–80 times and 80–stop distances. Reproduce:
// node --import tsx scripts/starter-bench.ts. Verified against Rapier in tests.
export const stockBench: readonly (readonly [number, number])[] = [
  [3.6, 16.3],
  [4.1, 17.2],
  [3.8, 16.7],
  [2.9, 15.8],
  [3, 17.9],
  [3, 14.3],
  [2.1, 13.5],
  [8.3, 20],
  [7.5, 18.7],
  [7, 18.1],
  [7.9, 18.2],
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
