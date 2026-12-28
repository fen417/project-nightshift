// Mean speed at full throttle over seconds 110–120 on the level dry test
// runway. Measured with the actual 100 Hz drivetrain, not the gearing cap;
// reproduce with: node --import tsx scripts/top-speed-bench.ts
import type { Build } from '../../shared/catalog'
export const speedBench: readonly (readonly [number, number])[] = [
  [227, 283],
  [205, 236],
  [254, 317],
  [244, 313],
  [221, 284],
  [268, 297],
  [306, 358],
  [148, 190],
  [172, 221],
  [186, 237],
  [160, 206],
]
export function measuredSpeed(b: Build) {
  if (b.height || b.compound || b.ratio !== 1 || b.gearing.some((g) => g !== 1)) return undefined
  const levels = Object.values(b.mods)
  const profile = levels.every((v) => v === 0) ? 0 : levels.every((v) => v === 3) ? 1 : -1
  if (profile === -1) return undefined
  return speedBench[b.id]?.[profile]
}
