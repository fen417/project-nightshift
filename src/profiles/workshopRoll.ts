// Free-workshop shortcuts operate on the preview only. No profile keys or wire IDs.
import { parts, type Build, type Upgrade } from '../../shared/catalog'
import { features, fitGear, variants } from '../../shared/customization'
import { aeroKits } from '../../shared/garageStudio'
import { baseGraphic, graphicRecord, monochrome, paired, type Panel } from '../../shared/graphics'
import { printSpaces } from '../../shared/printSpace'

// Body paint, primary and secondary inks, and a matching underglow. Template and sticker
// IDs refer to the existing editable artwork library, not images baked into the paint.
export const liveries = [
  { name: 'Полярная ночь', layout: 'club', template: 0, badge: 11, body: '#19273c', ink: '#d9f5ff', accent: '#46cdd5', neon: 21 },
  { name: 'Лиора GP', layout: 'grid', template: 1, badge: 33, body: '#972b22', ink: '#fff5de', accent: '#f9be62', neon: 7 },
  { name: 'Перевал 86', layout: 'rally', template: 2, badge: 12, body: '#273831', ink: '#ffe8ab', accent: '#ee7860', neon: 26 },
  { name: 'Солнечная дуга', layout: 'sweep', template: 3, badge: 3, body: '#43283f', ink: '#ffc177', accent: '#ff729c', neon: 16 },
  { name: 'Импульс', layout: 'club', template: 8, badge: 24, body: '#181c2b', ink: '#65e7ce', accent: '#fe88b6', neon: 15 },
  { name: 'Кобальт', layout: 'grid', template: 6, badge: 23, body: '#c1c9ce', ink: '#1c3c69', accent: '#376daa', neon: 19 },
  { name: 'Чёрный флаг', layout: 'rally', template: 7, badge: 35, body: '#282c30', ink: '#172030', accent: '#f6bd37', neon: 12 },
  { name: 'Метеор', layout: 'sweep', template: 9, badge: 9, body: '#233651', ink: '#ffba53', accent: '#fff2df', neon: 33 },
  { name: 'Пит-лейн', layout: 'grid', template: 16, badge: 34, body: '#efe4c6', ink: '#293947', accent: '#bf4b35', neon: 26 },
  { name: 'Отлив', layout: 'club', template: 17, badge: 10, body: '#163431', ink: '#77d1c9', accent: '#e9f7d4', neon: 23 },
] as const

const upgrades = Object.keys(parts) as Upgrade[]
export const maxed = (car: Build) => upgrades.every(k => car.mods[k] === 3)
export function maxFreeParts(car: Build) {
  // Gear ratios trade torque for top speed; there is no "best" ratio. Keep the driver's setup.
  for (const k of upgrades) car.mods[k] = 3
}

export function rollFreeBuild(car: Build, previous = -1, rng = Math.random) {
  const rand = (n: number) => Math.floor(rng() * n)
  const lastValid = previous >= 0 && previous < liveries.length
  let index = rand(liveries.length - Number(lastValid))
  if (lastValid && index >= previous) index++
  const kit = liveries[index]
  for (const k of features) {
    // A single coherent paint/livery system; never overlay random stock decals on top.
    if (k !== 'vinyl' && k !== 'sticker' && k !== 'neon') car[k] = rand(variants(car.id, k))
  }
  car.paint = kit.body
  car.accent = kit.accent
  car.neon = kit.neon
  car.aero = 1 + rand(aeroKits.length - 1)
  car.vinyl = car.sticker = 0
  delete car.layers
  for (const k of upgrades) car.mods[k] = 1 + rand(3)
  car.ratio = [0.9, 0.95, 1, 1.05, 1.1][rand(5)]
  car.gearing.fill(1)
  car.gearing.forEach((_, i) => {
    const steps = rand(7) - 3
    for (let n = 0; n < Math.abs(steps); n++) fitGear(car, i, Math.sign(steps))
  })

  const luma = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05
  }
  // Normalized panel positions; scale in physical metres at the artwork's native
  // aspect ratio. Paired side prints stay readable on both sides, including text.
  const print = (panel: Panel, art: string, x: number, y: number, span: number, aspect: number) => {
    const chart = printSpaces[car.id][panel]
    const w = Math.round(1000 * Math.min(chart.w * span, chart.h * (0.93 - 2 * Math.abs(y)) * aspect))
    // Some hoods and roofs take the accent paint. A sponsor label must remain legible there.
    const accentPanel = (panel === 'roof' && car.roof !== 0) ||
      (panel === 'hood' && (car.hood === 1 || car.hood === 2))
    const ground = luma(accentPanel ? kit.accent : kit.body)
    const contrast = (ink: string) => Math.max(luma(ink) / ground, ground / luma(ink))
    const labelInk = [kit.ink, kit.accent, kit.body].reduce((a, b) => contrast(a) >= contrast(b) ? a : b)
    return graphicRecord({
      ...baseGraphic(panel, art), x: Math.round(1000 * x), y: Math.round(1000 * y),
      w, h: Math.round(w / aspect), color: art[0] === 's' ? labelInk : kit.ink,
      accent: accentPanel ? kit.body : kit.accent, flags: (panel === 'left' ? paired : 0) | (art[0] === 's' ? monochrome : 0),
    })
  }
  const main = 't' + kit.template, badge = 's' + kit.badge
  switch (kit.layout) {
    case 'grid':
      car.graphics = [print('left', main, -0.015, 0.10, 0.42, 4), print('hood', badge, 0, 0.02, 0.45, 4), print('roof', main, 0, 0.05, 0.53, 4)]
      break
    case 'rally':
      car.graphics = [print('left', main, 0.03, 0.04, 0.41, 4), print('hood', main, 0, 0.06, 0.65, 4), print('roof', badge, 0, -0.11, 0.55, 4)]
      break
    case 'sweep':
      car.graphics = [print('left', main, 0.05, -0.06, 0.57, 4), print('hood', badge, 0.18, 0.04, 0.32, 4)]
      break
    case 'club':
      car.graphics = [print('left', main, 0, 0.07, 0.49, 4), print('hood', badge, -0.17, -0.03, 0.3, 4), print('backglass', main, 0, 0.30, 0.45, 4)]
      break
  }
  return index
}
