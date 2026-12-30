// Free-workshop shortcuts operate on the preview only. No profile keys or wire IDs.
import { parts, type Build, type Upgrade } from '../../shared/catalog'
import { variants, type Feature } from '../../shared/customization'
import { aeroKits } from '../../shared/garageStudio'
import { baseGraphic, graphicRecord, monochrome, paired, type Panel, type GraphicRecord } from '../../shared/graphics'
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
  { name: 'Boost Lab', layout: 'grid', template: 4, badge: 13, body: '#202a34', ink: '#e6e9df', accent: '#b0ed30', neon: 24 },
  { name: 'Борт 27', layout: 'number', template: 10, badge: 32, body: '#e4dfcf', ink: '#263450', accent: '#b74032', neon: 8 },
  { name: 'Сигнал', layout: 'sweep', template: 11, badge: 24, body: '#182333', ink: '#c8e6f4', accent: '#4ba3e7', neon: 20 },
  { name: 'Сапсан', layout: 'sweep', template: 12, badge: 9, body: '#403a31', ink: '#f3ece0', accent: '#d99736', neon: 7 },
  { name: 'Горный хребет', layout: 'rally', template: 13, badge: 32, body: '#314354', ink: '#e6edf2', accent: '#7ea8c8', neon: 21 },
  { name: 'After Dark', layout: 'club', template: 15, badge: 4, body: '#402543', ink: '#ffc58a', accent: '#e77d9f', neon: 16 },
  { name: 'Сакура', layout: 'garden', template: 18, badge: 17, body: '#e7dbd4', ink: '#9c3657', accent: '#6e465b', neon: 30 },
  { name: 'Феникс', layout: 'crest', template: 19, badge: 5, body: '#191d24', ink: '#e67837', accent: '#f7d364', neon: 36 },
  { name: 'Нефритовый змей', layout: 'garden', template: 22, badge: 16, body: '#192f35', ink: '#9bd5bc', accent: '#74def5', neon: 37 },
  { name: 'Стартовая решётка', layout: 'number', template: 23, badge: 33, body: '#263959', ink: '#f0f4eb', accent: '#e3b83f', neon: 8 },
  { name: 'Северный ветер', layout: 'sweep', template: 5, badge: 26, body: '#283f51', ink: '#d1e6eb', accent: '#78b6d6', neon: 21 },
  { name: 'Два берега', layout: 'garden', template: 14, badge: 29, body: '#dcd5bf', ink: '#287f84', accent: '#364963', neon: 23 },
  { name: 'Сектор 03', layout: 'number', template: 20, badge: 22, body: '#292c31', ink: '#cee83c', accent: '#f5f6e9', neon: 24 },
  { name: 'Встречный поток', layout: 'crest', template: 21, badge: 5, body: '#751925', ink: '#f0e9dc', accent: '#9ca7bd', neon: 11 },
  { name: 'Кицунэ', layout: 'club', template: 18, badge: 17, body: '#36283b', ink: '#e4a263', accent: '#f0c6b4', neon: 25 },
  { name: 'Медная миля', layout: 'crest', template: 2, badge: 25, body: '#342f2b', ink: '#dfc39b', accent: '#b86c48', neon: 26 },
  { name: 'Графитовый шеврон', layout: 'sweep', template: 6, badge: 31, body: '#d6d7d3', ink: '#313844', accent: '#d86c3b', neon: 6 },
  { name: 'Ледяное кольцо', layout: 'grid', template: 13, badge: 8, body: '#394563', ink: '#d8efff', accent: '#6fa1ce', neon: 21 },
  { name: 'Дельта 86', layout: 'rally', template: 10, badge: 21, body: '#344940', ink: '#e6e3b3', accent: '#97b95f', neon: 22 },
  { name: 'Ночной порт', layout: 'garden', template: 0, badge: 10, body: '#1a3b39', ink: '#e2d6ac', accent: '#6dc2cc', neon: 9 },
  { name: 'Лиора Дрифт', layout: 'rally', template: 3, badge: 6, body: '#e2d7c0', ink: '#9c2834', accent: '#583f54', neon: 27 },
  { name: 'Чёрная полоса', layout: 'number', template: 1, badge: 35, body: '#262a2e', ink: '#f1ecdf', accent: '#8f989d', neon: 32 },
  { name: 'Караван', layout: 'club', template: 12, badge: 12, body: '#6b6253', ink: '#fff2da', accent: '#3c564e', neon: 31 },
  { name: 'Клубное ралли', layout: 'crest', template: 7, badge: 33, body: '#e0e0d5', ink: '#1d2935', accent: '#b77d35', neon: 7 },
  { name: 'Призма', layout: 'garden', template: 8, badge: 7, body: '#41345e', ink: '#b9edcf', accent: '#79b9ea', neon: 42 },
  { name: 'Красная линия', layout: 'grid', template: 9, badge: 5, body: '#e7dbd4', ink: '#6d262f', accent: '#242f3f', neon: 11 },
  { name: 'Городская петля', layout: 'rally', template: 17, badge: 30, body: '#354635', ink: '#e7efdf', accent: '#a1bc6d', neon: 22 },
  { name: 'Электросеть', layout: 'crest', template: 11, badge: 31, body: '#171f30', ink: '#57a9e8', accent: '#dbed79', neon: 18 },
  { name: 'Ультрамарин', layout: 'sweep', template: 22, badge: 19, body: '#24365f', ink: '#dbd6f3', accent: '#9fa5f0', neon: 29 },
  { name: 'Карбоновая дуга', layout: 'grid', template: 19, badge: 27, body: '#25252a', ink: '#f28d78', accent: '#f2dfba', neon: 27 },
  { name: 'BRAKERZZ', layout: 'wordmark', body: '#101012', ink: '#f7f7f7', accent: '#ffcf28', neon: 7 },
  { name: '1С:Фитнес клуб', layout: 'fitness', body: '#f3f5f9', ink: '#003459', accent: '#3caae1', neon: 21 },
] as const

const upgrades = Object.keys(parts) as Upgrade[]
// Explicitly whitelist visual geometry/material choices. Compound and ride height
// are in the appearance menu but change the tyres, load transfer and landing.
const visualFeatures = ['finish', 'tint', 'roof', 'hood', 'wing', 'front', 'rear', 'skirts', 'body', 'rims'] as const satisfies readonly Feature[]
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
  // Preserve every installed upgrade, transmission setting, tyre compound,
  // suspension height and condition. This shortcut writes only the visual fields.
  for (const k of visualFeatures) car[k] = rand(variants(car.id, k))
  car.paint = kit.body
  car.accent = kit.accent
  car.neon = kit.neon
  car.aero = 1 + rand(aeroKits.length - 1)
  car.vinyl = car.sticker = 0
  delete car.layers
  if (kit.layout === 'wordmark') {
    // Two independent, editable inks on each side, rather than pairing the
    // individual halves (which would reverse their order on the far side).
    // Keep the background dark and the lettering away from wheel arches.
    car.hood = car.roof = 0
    car.finish = car.rims = 2
    car.graphics = (['left', 'right', 'hood'] as const).flatMap(panel => {
      const chart = printSpaces[car.id][panel]
      const width = chart.w * (panel === 'hood' ? 0.85 : 0.35)
      const height = Math.min(width / 5.7, chart.h * (panel === 'hood' ? 0.30 : 0.40))
      return [
        { text: 'BRAKER', center: -0.14, fraction: 0.72, color: kit.ink },
        { text: 'ZZ', center: 0.35, fraction: 0.38, color: kit.accent },
      ].map(({ text, center, fraction, color }) => graphicRecord({
        ...baseGraphic(panel, 'w0'), data: text, color,
        x: Math.round(1000 * (center * width / chart.w + (panel === 'left' ? 0.023 : panel === 'right' ? -0.023 : 0))),
        y: panel === 'hood' ? 0 : 60,
        w: Math.round(1000 * fraction * width), h: Math.round(1000 * height),
      }))
    })
    return index
  }
  if (kit.layout === 'fitness') {
    // Original motorsport interpretation: the site's white, navy and sky-blue
    // palette, data/pulse stripes and tiny orange highlights, not a logo import.
    car.finish = 1
    car.tint = 1
    car.hood = 0
    car.roof = 1
    car.rims = 2
    car.wing = car.front = car.rear = car.skirts = 1
    car.body = 0
    car.aero = 1
    const sky = '#66bcf7', blue = '#1ea0de', orange = '#f17e00', muted = '#474766'
    // Positions and sizes are proportions of the panel chart, so the lettering
    // stays on the central doors across all 11 body styles.
    const print = (
      panel: Panel, art: string, color: string, x: number, y: number, width: number, height: number,
      accent = kit.accent as string, data = '',
    ): GraphicRecord => {
      const chart = printSpaces[car.id][panel]
      return graphicRecord({
        ...baseGraphic(panel, art), color, accent, data,
        x: Math.round(x * 1000), y: Math.round(y * 1000),
        w: Math.round(width * chart.w * 1000), h: Math.round(height * chart.h * 1000),
      })
    }
    car.graphics = (['left', 'right'] as const).flatMap(panel => {
      const rear = panel === 'left' ? 1 : -1
      const center = rear * 0.023
      return [
        // A continuous two-ink rocker graphic remains intentional at wheel cut-outs.
        print(panel, 't14', blue, 0, -0.355, 0.98, 0.28, sky),
        print(panel, 'v2', orange, rear * 0.37, -0.13, 0.11, 0.16),
        // Offset the identity itself away from the front quarter vents.
        print(panel, 'w1', kit.ink, center, 0.125, 0.35, 0.28, kit.accent, '1С:Фитнес клуб'),
        print(panel, 'v16', blue, center - 0.115, -0.12, 0.105, 0.13),
        print(panel, 'w1', muted, center + 0.055, -0.12, 0.19, 0.12, sky, 'CRM · УЧЁТ'),
      ]
    })
    car.graphics.push(
      print('hood', 't14', blue, 0, -0.29, 0.90, 0.40, sky),
      print('hood', 'w1', kit.ink, 0, 0.135, 0.77, 0.23, kit.accent, '1С:Фитнес клуб'),
      print('hood', 'v16', blue, 0, -0.045, 0.44, 0.10),
      print('roof', 'w0', kit.ink, 0, 0.015, 0.45, 0.40, sky, '42'),
      print('roof', 'v2', orange, 0, -0.30, 0.25, 0.12),
      print('rear', 'w1', kit.ink, 0, 0.11, 0.47, 0.24, sky, 'CRM · УЧЁТ'),
      print('rear', 'v4', blue, 0, -0.24, 0.88, 0.21),
    )
    return index
  }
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
    case 'number':
      car.graphics = [print('left', main, 0, 0.19, 0.46, 4), print('left', badge, 0, -0.25, 0.14, 4), print('roof', main, 0, 0.02, 0.7, 4)]
      break
    case 'garden':
      car.graphics = [print('left', main, -0.01, 0.02, 0.60, 4), print('hood', main, 0, 0.01, 0.88, 4), print('backglass', badge, 0, 0.28, 0.48, 4)]
      break
    case 'crest':
      car.graphics = [print('left', main, 0.02, 0.05, 0.48, 4), print('hood', main, 0, -0.02, 0.86, 4), print('rear', badge, 0, 0.09, 0.45, 4)]
      break
  }
  return index
}
