/** Named profiles are immutable recipes; the player's last custom recipe survives switching away. */
export function namedGraphics(t: number) {
  t = Math.max(0, Math.min(3, Math.round(t) || 0))
  return {
    base: t,
    environment: t,
    traffic: t,
    asphalt: t,
    particles: t,
    mirrors: t,
    shadow: t === 0 ? 0 : t === 3 ? 2 : 1,
    bloom: t > 0,
    fxaa: true,
    // 0 = spatial AA, 1 = native temporal, 2 = temporal from 75% per axis.
    temporal: t >= 2 ? 1 : 0,
    // 0 = no hardware multisampling, 1 = 2×, 2 = 4×.
    // Named High/Ultra already use a single-sample depth texture. Do not
    // secretly activate MSAA when the player disables AO/SSR.
    msaa: 0,
    indirect: t >= 2,
    headShadows: t >= 2,
    fixtureLight: t >= 2,
    coatProbes: t >= 2,
    wetFinish: t >= 2,
    districtPracticals: t >= 2,
    coachworkFilm: t >= 2,
    mechanicalFx: t >= 2,
    surfacePbr: t >= 1,
    lightHaze: t >= 2,
    nightGrade: t >= 1,
    filmStock: 0,
    lensGlare: t >= 2,
    speedFov: true,
    speedBlur: t >= 1,
    roadShake: t >= 1,
    tyreSpray: true,
    ao: t >= 2,
    ssr: t >= 2,
  }
}
export type GraphicsRecipe = ReturnType<typeof namedGraphics>
/** True only when the corresponding GLSL inputs cannot become active.
 * This also covers an exact custom Low recipe, without hiding independent
 * overrides. Apply it to materials created after View.quality as well. */
export function liteStreet(g: GraphicsRecipe) {
  return !g.asphalt && !g.environment && !g.particles && !g.mirrors && !g.shadow && !g.ao && !g.ssr &&
    !g.fixtureLight && !g.surfacePbr && !g.wetFinish && !g.coatProbes && !g.lightHaze && !g.districtPracticals
}
export function liteVehicle(g: GraphicsRecipe) {
  return liteStreet(g) && !g.traffic && !g.coachworkFilm && !g.mechanicalFx
}
// The game can keep a wet road under cloud cover with no rain. Never switch
// programs mid-cycle as variable weather dries out or a replay seeks.
export function dryAsphalt(g: GraphicsRecipe, weather: { mode: number; wet: number; rain: number }) {
  return g.base === 0 && weather.mode === 0 && weather.wet === 0 && weather.rain === 0 && liteStreet(g)
}
export type GraphicControl = Exclude<keyof GraphicsRecipe, 'base'>
const keys = Object.keys(namedGraphics(2)) as (keyof GraphicsRecipe)[]
export function validRecipe(raw: unknown, fallback = 2): GraphicsRecipe {
  const d = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const base =
    typeof d.base === 'number' && Number.isInteger(d.base) && d.base >= 0 && d.base <= 3 ? d.base : fallback
  const r = namedGraphics(base)
  for (const k of keys) {
    const v = d[k]
    if (typeof r[k] === 'boolean' && typeof v === 'boolean') Reflect.set(r, k, v)
    if (
      typeof r[k] === 'number' &&
      typeof v === 'number' &&
      Number.isInteger(v) &&
      v >= 0 &&
      v <= (k === 'shadow' || k === 'msaa' || k === 'temporal' ? 2 : 3)
    )
      Reflect.set(r, k, v)
  }
  // Preserve existing custom AA choices; named profiles get the new defaults.
  if (!Object.hasOwn(d, 'temporal')) r.temporal = 0
  // Existing custom High/Ultra profiles with both depth effects disabled
  // were rendered with automatic MSAA. Preserve that appearance when loading
  // an older recipe; the new field is explicit and all future edits retain it.
  // A missing/invalid recipe alone cannot activate MSAA.
  if (!Object.hasOwn(d, 'msaa') && d.ao === false && d.ssr === false && base >= 2)
    r.msaa = base - 1
  return r
}
export interface GraphicState {
  quality: number
  customActive: boolean
  customSaved: boolean
  customRecipe: GraphicsRecipe
  contactShade: boolean
  wetReflection: boolean
  carShadows: boolean
}
export function effectiveGraphics(s: GraphicState) {
  if (s.customActive) return s.customRecipe
  const r = namedGraphics(s.quality)
  r.ao &&= s.contactShade
  r.ssr &&= s.wetReflection
  if (!s.carShadows) r.shadow = 0
  return r
}
export function selectGraphics(s: GraphicState, menu: number) {
  if (menu === 4) {
    if (!s.customSaved) {
      s.customRecipe = { ...effectiveGraphics(s) }
      s.customSaved = true
    }
    s.quality = s.customRecipe.base
    s.customActive = true
  } else if (Number.isInteger(menu) && menu >= 0 && menu <= 3) {
    s.customActive = false
    s.quality = menu
    s.contactShade = true
    s.wetReflection = true
    s.carShadows = true
  }
}
export function editGraphics(s: GraphicState, key: GraphicControl, value: unknown) {
  if (!keys.includes(key) || (key as string) === 'base') return
  s.customRecipe = validRecipe({ ...effectiveGraphics(s), [key]: value }, s.quality)
  s.customActive = true
  s.customSaved = true
}

/** Hot path: use without allocating a complete profile for each car/frame. */
export const vehicleGrade = (s: GraphicState) => (s.customActive ? s.customRecipe.traffic : s.quality)
