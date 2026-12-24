import type { Build } from '../../shared/catalog'

// Render-only equipment programme for the five existing divisions. Keep the
// authoritative stock id, suspension, wheel radius, hit hull and upgrades intact.
export const policeAppearance = [
  {
    width: 1.24,
    depth: 0.29,
    height: 0.091,
    pods: 5,
    guard: 'patrol',
    rim: 0x969eaa,
    spokes: 8,
    tint: 1,
    aerial: 0.34,
  },
  {
    width: 1.15,
    depth: 0.24,
    height: 0.064,
    pods: 5,
    guard: 'interceptor',
    rim: 0x576576,
    spokes: 7,
    tint: 1,
    aerial: 0.25,
  },
  {
    width: 1.46,
    depth: 0.35,
    height: 0.128,
    pods: 6,
    guard: 'heavy',
    rim: 0x383f4b,
    spokes: 6,
    tint: 2,
    aerial: 0.43,
  },
  {
    width: 1.04,
    depth: 0.235,
    height: 0.057,
    pods: 4,
    guard: 'response',
    rim: 0xa5afbe,
    spokes: 10,
    tint: 1,
    aerial: 0.16,
  },
  {
    width: 0.92,
    depth: 0.205,
    height: 0.046,
    pods: 4,
    guard: 'stealth',
    rim: 0x525d71,
    spokes: 5,
    tint: 2,
    aerial: 0.12,
  },
] as const
export const equipment = (tier: number) => policeAppearance[tier] ?? policeAppearance[0]
// The shader adds the official division-specific markings to every paint LOD;
// don't stack the generic upgrade vinyl beneath them. No mutation of Car.build.
export const policeVisualBuild = (b: Build, tier?: number): Build =>
  tier === undefined ? b : { ...b, vinyl: 0, neon: 0, tint: equipment(tier).tint }

export function detailBudget(grade: number) {
  return grade >= 3 ? 4 : grade === 2 ? 2 : grade === 1 ? 1 : 0
}
// At Medium the single exterior slot is police-only. At higher presets police
// compete for the *existing* civilian budget, active response has first choice.
export function trafficDetailScore(d: number, police: boolean, siren: boolean, grade: number) {
  if (grade < 1 || (grade < 2 && !police)) return Infinity
  return d - (police ? (siren ? 16 : 9) : 0)
}
