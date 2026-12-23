import bow from '../../shared/glazing.json'
import dimensions from '../../shared/starterGlazing.json'
import type { Model } from '../../shared/catalog'
// Shared cross-car section of the outer greenhouse, not the tint material.
export const sideBow = (key: Model['shape']) =>
  (bow.sideByShape as Partial<Record<Model['shape'], number>>)[key] ?? bow.side
type Fit = (typeof dimensions)['yarix']
export const starterGlass = (key: Model['shape']): Fit | undefined =>
  Object.hasOwn(dimensions, key) ? dimensions[key as keyof typeof dimensions] : undefined

// Clear pane (0), outside of the ceramic frit (1), and the pressed body flange (2).
// Coordinates address the very same support surface used by the GLB and the wiper motor.
export function glassRing(a: Fit, u: number, v: number, layer = 0): [number, number] {
  if (layer === 2) return [u, v]
  const w = 1 - a.jamb - a.splay * (v ** 8 + (1 - v) ** 8) + (layer ? 0.021 : 0)
  const lo = a.sill + 0.037 * Math.abs(u) ** 6 - (layer ? 0.035 : 0)
  const hi = 1 - a.header - 0.046 * Math.abs(u) ** 8 + (layer ? 0.026 : 0)
  return [w * u, lo + (hi - lo) * v]
}
