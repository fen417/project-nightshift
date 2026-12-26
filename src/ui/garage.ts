import { rimSpokes } from '../rendering/rimDesign'
import { garageIcon, partDrawing } from './garageArt'
import { rosterImage } from './lobbyGrid'
import { measuredSpeed } from '../profiles/speedBench'
import { type Build, models, parts, stock, tune, type Upgrade } from '../../shared/catalog'
import {
  features,
  options,
  prices,
  variants,
  fitGear,
  neonPresets,
  type Feature,
} from '../../shared/customization'
import {
  aeroKits,
  applyDesign,
  coatings,
  compareParts,
  hasStyleChange,
  installCost,
  marks,
  markShapes,
  MAX_VINYL_LAYERS,
  newLayer,
  effectivePlacement,
  editablePreset,
  canEditPreset,
  unpackVinyl,
  snapshot,
} from '../../shared/garageStudio'
import { hasCrewReward } from '../careerKings'
import { type Career, cost, repair } from '../career'
import type { FreeGarage } from '../profiles/freeGarage'
import { stickerThumbnail } from '../rendering/livery'
import { aftermarketRim } from '../rendering/rimDesign'
import { icon, money, pad } from './icons'
import { policeCompact } from './policeDossier'
import { canSwitchPoliceCar } from '../policeCareer'

const surfaces = [
  ['both', 'Оба борта'],
  ['left', 'Левый'],
  ['right', 'Правый'],
  ['hood', 'Капот'],
  ['roof', 'Крыша'],
  ['rear', 'Задняя часть'],
] as const
type Surface = (typeof surfaces)[number][0]
const surfaceName = (surface: Surface) => surfaces.find(([key]) => key === surface)?.[1] ?? 'Оба борта'
const coordinates = [
  ['u', 'Горизонталь', -100, 100, 1, 100, '%'],
  ['v', 'Вертикаль', -100, 100, 1, 100, '%'],
  ['scale', 'Масштаб', 15, 230, 1, 100, '%'],
  ['angle', 'Поворот', -180, 180, 1, 1, '°'],
] as const
type Coordinate = (typeof coordinates)[number][0]
const safeText = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  )
const layerName = (l: NonNullable<Build['layers']>[number]) =>
  l.decal ? (options.sticker[l.decal + 1] ?? 'Наклейка') : (marks[l.motif] ?? marks[0])
const sample = (motif: number, color: string) =>
  `<svg viewBox="-1 -1 2 2" class="vinyl-sample" aria-hidden="true" fill="${color}">${(markShapes[motif] ?? []).map((polygon) => `<polygon points="${polygon.map(([x, y]) => `${x},${-y}`).join(' ')}"/>`).join('')}</svg>`
const stickerSample = (id: number) => {
  const url = stickerThumbnail(id)
  return url
    ? `<img class="sticker-sample" src="${url}" alt="" draggable="false">`
    : '<span class="layer-decal">LOGO</span>'
}
const rimColor = (n: number) => '#' + n.toString(16).padStart(6, '0')
function rimSample(id: number, shape: (typeof models)[number]['shape']) {
  const d = aftermarketRim(id)
  let artwork = ''
  if (d) {
    const fill = rimColor(d.paint),
      edge = rimColor(d.machined)
    if (d.disc) {
      artwork = `<circle r="23" fill="${fill}" stroke="${edge}"/>${Array.from({ length: d.count }, (_, i) => `<rect transform="rotate(${(i * 360) / d.count})" x="15" y="-2.4" width="6" height="4.8" rx="1" fill="#091321" stroke="${edge}" stroke-width=".5"/>`).join('')}`
    } else {
      for (let i = 0; i < d.count; i++) {
        const a = (i * Math.PI * 2) / d.count
        for (const path of d.paths) {
          const point = ([r, s, w]: readonly [number, number, number, number], side: number) => {
            const angle = a + s + (side * w) / r
            return [Math.cos(angle) * r * 23, Math.sin(angle) * r * 23].map((n) => n.toFixed(2)).join(',')
          }
          artwork += `<polygon points="${[...path.map((k) => point(k, 1)), ...[...path].reverse().map((k) => point(k, -1))].join(' ')}" fill="${fill}" stroke="${edge}" stroke-width=".6"/>`
        }
      }
    }
    artwork += `<circle r="22.5" fill="none" stroke="${edge}" stroke-width="${d.lip === 'step' ? 2.8 : 1.3}"/>`
  } else {
    const fill = ['#adb8be', '#c6a96c', '#4b525e'][id] ?? '#bbc7cf'
    const count = rimSpokes(shape, id)
    const spoke =
      id === 1
        ? 'M3 0 20-6 21-5 6 0 21 5 20 6Z'
        : id === 0
          ? 'M3-2 17-4 22-7 22-3 15 0 22 3 22 7 17 4 3 2Z'
          : 'M3-2 21-6 22 3 5 3Z'
    artwork = Array.from(
      { length: count },
      (_, i) =>
        `<path transform="rotate(${(i * 360) / count})" d="${spoke}" fill="${fill}" stroke="#c0c7cc" stroke-width=".6"/>`,
    ).join('')
  }
  return `<svg class="rim-sample" viewBox="-30 -30 60 60" aria-hidden="true"><circle r="28" fill="#0a1017" stroke="#354757" stroke-width="2"/><circle r="23" fill="#263039" stroke="#8798a2" stroke-width="1.2"/><circle r="19" fill="#4e555b" stroke="#121a22" stroke-width="2"/><path d="M-19 7L-10 10L-10 17L-16 17Z" fill="#ad5142"/>${artwork}<circle r="6" fill="#78858f" stroke="#d2dce4"/>${[0, 1, 2, 3, 4].map((i) => `<circle cx="${Math.cos((i * 2 * Math.PI) / 5) * 3.4}" cy="${Math.sin((i * 2 * Math.PI) / 5) * 3.4}" r=".95" fill="#16222c"/>`).join('')}</svg>`
}
const palette = [
  '#d7e5ef',
  '#b6afb2',
  '#505768',
  '#12151e',
  '#b03722',
  '#fb322d',
  '#ff7531',
  '#ffbf39',
  '#c7fc49',
  '#14c598',
  '#04bbda',
  '#2471ec',
  '#8765fd',
  '#e859ac',
]
const styleGroups = [
  {
    id: 'body',
    name: 'Кузов',
    hint: 'Аэродинамика · обвесы · детали',
    keys: ['front', 'rear', 'skirts', 'wing', 'body', 'hood', 'roof', 'height'],
  },
  { id: 'paint', name: 'Окраска', hint: 'Цвета · покрытие · стекло', keys: ['finish', 'tint'] },
  { id: 'graphics', name: 'Винилы', hint: 'Готовые рисунки · наклейки · слои', keys: ['vinyl', 'sticker'] },
  { id: 'lights', name: 'Неон', hint: 'Подсветка днища · цвет и эффект', keys: ['neon'] },
  { id: 'wheels', name: 'Колёса', hint: 'Диски · профиль шин', keys: ['rims', 'compound'] },
  { id: 'designs', name: 'Проекты', hint: 'Сохранённые варианты · номерной знак', keys: [] },
] satisfies { id: string; name: string; hint: string; keys: Feature[] }[]
type StyleGroup = (typeof styleGroups)[number]['id']
const styleSections: Partial<Record<StyleGroup, { id: string; label: string; keys: Feature[] }[]>> = {
  body: [
    { id: 'kits', label: 'Комплекты', keys: [] },
    { id: 'front', label: 'Перед', keys: ['front'] },
    { id: 'hood', label: 'Капот', keys: ['hood'] },
    { id: 'rear', label: 'Зад', keys: ['rear'] },
    { id: 'wing', label: 'Спойлер', keys: ['wing'] },
    { id: 'side', label: 'Пороги', keys: ['skirts'] },
    { id: 'arches', label: 'Арки', keys: ['body'] },
    { id: 'height', label: 'Посадка', keys: ['height'] },
    { id: 'roof', label: 'Крыша', keys: ['roof'] },
  ],
  paint: [
    { id: 'palette', label: 'Палитра', keys: [] },
    { id: 'finish', label: 'Покрытие', keys: ['finish'] },
    { id: 'tint', label: 'Тонировка', keys: ['tint'] },
  ],
  wheels: [
    { id: 'rims', label: 'Диски', keys: ['rims'] },
    { id: 'tires', label: 'Шины', keys: ['compound'] },
  ],
  graphics: [
    { id: 'vinyl', label: 'Винилы', keys: ['vinyl'] },
    { id: 'sticker', label: 'Наклейки', keys: ['sticker'] },
    { id: 'layers', label: 'Редактор слоёв', keys: [] },
  ],
}

const featureNotes: Partial<Record<Feature, string>> = {
  neon: 'Выберите оттенок или эффект. В ночной мастерской сразу видно подсветку.',
  vinyl: 'Выберите готовый винил, затем разложите его на свободно перемещаемые слои.',
  sticker: 'Готовая наклейка. Индивидуальные рисунки создаются в редакторе слоёв.',
  compound: 'Sport — сбалансированно; низкий профиль — сухая дорога, Touring — дождь.',
}
const category = {
  coupe: 'Спорткупе',
  hatch: 'Хетчбэк',
  yarix: 'Городской хетчбэк',
  volf: 'Высокий хетчбэк',
  verto: 'Семиместный компактвэн',
  sedan: 'Седан',
  fastback: 'Маслкар',
  sport: 'Суперкар',
  suv: 'Внедорожник',
  gt: 'Гран-туризмо',
}
// Factory character, not performance promises: these notes describe the stock setup.
const characterNotes: Record<(typeof models)[number]['shape'], string> = {
  coupe: 'Шестёрка раскрывается на оборотах. Задний привод охотно доворачивает машину под газом.',
  hatch:
    'На разгоне слышен высокий впуск. Короткая пауза при переключении помогает держать лёгкий хетчбэк в тяге.',
  fastback:
    'Низкий пульсирующий V8 тянет с середины оборотов. На мокрой дороге задняя ось раньше уходит в скольжение.',
  sedan:
    'В салоне мотор заметно приглушён. Быстрая семиступенчатая коробка и полный привод дают плавный разгон.',
  suv: 'Бас выхлопа слышен ещё на низких оборотах. Мягкая подвеска дольше раскачивается, коробка переключается без спешки.',
  gt: 'Мотор любит обороты, выпуск хорошо слышен под нагрузкой. Собранная подвеска и короткие переключения подходят быстрым дугам.',
  sport:
    'Высокий тон впуска, жёсткая подвеска и самая короткая пауза при смене передачи. Шины заметно чувствительнее к воде.',
  yarix: 'Высокий голос небольшого мотора, тихий сброс газа. Узкие шины срываются в скольжение постепенно.',
  volf: 'Мягкий звук впуска, тяга доступна с середины оборотов. В повороте передняя ось первой начинает распрямлять траекторию.',
  verto:
    'Двигатель приглушён из салона. Мягкая подвеска и длинная пауза коробки напоминают, что это семейный компактвэн.',
}
const partGroups = [
  { id: 'power', name: 'Мотор', hint: 'Мощность и тяга', keys: ['engine', 'turbo', 'intake', 'exhaust'] },
  {
    id: 'chassis',
    name: 'Ходовая',
    hint: 'Управляемость и торможение',
    keys: ['springs', 'tires', 'brakes', 'weight'],
  },
  { id: 'drive', name: 'Трансмиссия', hint: 'Коробка, дифференциал и передачи', keys: ['gearbox', 'diff'] },
] satisfies { id: string; name: string; hint: string; keys: Upgrade[] }[]
const benefits: Record<Upgrade, string> = {
  engine: 'Мощность и момент',
  turbo: 'Тяга под наддувом',
  intake: 'Прирост мощности',
  exhaust: 'Мощность и выпуск',
  gearbox: 'Время переключения',
  springs: 'Жёсткость пружин',
  tires: 'Сцепление',
  brakes: 'Тормозное усилие. Путь зависит и от сцепления шин, особенно в дождь.',
  diff: 'Тяга в повороте',
  weight: 'Снижение массы',
}
const summary = (b: Build) => {
  const m = tune(b),
    measured = measuredSpeed(b)
  return `<div class="gmetrics"><span>Мощность <b>${m.hp} л. с.</b></span><span>Момент <b>${Math.round(m.nm)} Н·м</b></span><span>Масса <b>${Math.round(m.kg)} кг</b></span><span title="Теоретический предел передачи. Реальная скорость зависит от тяги и сопротивления воздуха.">По передаче <b>${Math.round(m.max)} км/ч</b></span></div><div class="line" title="Средняя скорость на 110–120-й секунде полного газа: сухая прямая, Balanced, без нитро. Замеры есть для заводской и полностью улучшенной сборки со стандартными настройками.">На стенде <b>${measured === undefined ? 'Нет замера для сборки' : measured + ' км/ч'}</b></div>`
}
export class Garage {
  tab = 'shop'
  styleGroup: StyleGroup = 'body'
  styleSection = 'kits'
  partGroup = 'power'
  draft: Build
  inspect = false
  night = true
  comparing = false
  layerIndex = 0
  motifMode: 'motif' | 'sticker' | undefined
  designSlot = 0
  private allowed(aero = 0) {
    const kit = aeroKits[aero]
    return !!kit && (!!this.free || !kit.reward || hasCrewReward(this.c.p, kit.reward))
  }
  get preview() {
    return this.comparing ? structuredClone(this.c.build) : this.draft
  }
  paintTarget: 'paint' | 'accent' = 'paint'
  constructor(
    public c: Career,
    public readonly free?: FreeGarage,
    public readonly lobby = false,
  ) {
    this.draft = structuredClone(c.build)
    if (free || lobby) this.tab = 'style'
    if (free) {
      this.styleGroup = 'wheels'
      this.styleSection = 'rims'
    }
  }
  get price() {
    return this.free ? 0 : installCost(this.c.build, this.draft)
  }
  get changed() {
    const saved = this.c.build,
      draft = this.draft
    // Saved vinyl layers can have a different property order after validation.
    if (hasStyleChange(saved, draft)) return true
    return (
      !!this.free &&
      (saved.ratio !== draft.ratio ||
        saved.gearing.some((v, i) => v !== draft.gearing[i]) ||
        (Object.keys(parts) as Upgrade[]).some((k) => saved.mods[k] !== draft.mods[k]))
    )
  }
  private collection(b: Build) {
    const m = tune(b),
      p = this.c.p
    const blocked = !canSwitchPoliceCar(p, b.id)
    const wear = b.wear
      .map((v, i) =>
        v > 0.01 ? ['Спереди', 'Сзади', 'Слева', 'Справа'][i] + ' ' + Math.round(v * 100) + '%' : '',
      )
      .filter(Boolean)
    const active = b.id === p.car,
      owned = this.c.owned(b.id)
    const cards = models
      .map((car, id) => {
        const status =
          p.car === id
            ? 'Активна'
            : this.free
              ? 'Доступна'
              : this.c.owned(id)
                ? 'В гараже'
                : p.rep < car.rep
                  ? car.rep + ' RP'
                  : money(car.price)
        return `<button class="garage-model ${id === b.id ? 'chosen' : ''}" data-act="model.${id}" aria-pressed="${id === b.id}">
        <img alt="" src="${rosterImage(id, import.meta.env.BASE_URL)}"><strong>${car.name}</strong><small>${status}</small></button>`
      })
      .join('')
    const action = this.free
      ? '<button class="primary" data-act="tab.style">К тюнингу</button>'
      : active
        ? `<button class="primary" data-act="repair" ${repair(b) ? '' : 'disabled'}>Ремонт　${money(repair(b))}</button>`
        : `<button class="primary" data-act="buy" ${blocked || p.rep < m.rep || (!owned && p.credits < m.price) ? 'disabled' : ''}>${blocked ? 'Идёт погоня' : owned ? 'Выбрать' : p.rep < m.rep ? 'Нужно ' + m.rep + ' RP' : p.credits < m.price ? 'Не хватает ' + money(m.price - p.credits) : 'Купить　' + money(m.price)}</button>`
    return `<div class="rail-caption"><h3>Автопарк <small>${pad(b.id + 1)} / ${pad(models.length)}</small></h3>
      <button class="info-toggle" data-act="details" aria-expanded="${this.details}">${this.details ? 'Закрыть' : 'Характеристики'}</button>${action}</div>
      ${
        this.details
          ? `<div class="garage-facts"><div>${summary(b)}<p>${m.cylinders} цил.　/　${m.gears.length} ст. · AT</p></div>
      <div><p>${characterNotes[m.shape]}</p>${this.free ? '<p>Все машины и детали открыты. Сборка для сети хранится отдельно от карьеры.</p>' : policeCompact(p, b.id, true)}</div></div>`
          : ''
      }
      ${this.track(cards, 'Автомобили', 'fleet')}
      ${!this.free && active && wear.length ? `<div class="wear-note">${wear.join(' · ')}</div>` : ''}`
  }

  private track(contents: string, label: string, type = '') {
    const arrow = (direction: number) =>
      `<button class="rail-arrow" data-act="rail.${direction}" aria-label="${direction < 0 ? 'Назад' : 'Вперёд'}">${icon('go')}</button>`
    return `<div class="rail-wrap ${type}">${arrow(-1)}<div class="tune-track" data-catalog aria-label="${label}">${contents}</div>${arrow(1)}</div>`
  }

  private featureChoices(b: Build, k: Feature) {
    const choices = options[k].slice(1, variants(b.id, k) + 1)
    const search =
      choices.length > 9
        ? `<label class="catalog-search"><input type="search" data-catalog-search placeholder="Поиск…" aria-label="Поиск по каталогу"></label>`
        : ''
    const cards = choices
      .map((name, i) => {
        const selected = b[k] === i,
          installed = this.c.build[k] === i
        let preview: string
        if (k === 'rims') preview = rimSample(i, models[b.id].shape)
        else if (k === 'sticker' && i) preview = stickerSample(i)
        else if (k === 'vinyl' && i) {
          const layer = editablePreset({ ...b, vinyl: i })[0]
          preview = layer ? sample(layer.motif, b.accent) : garageIcon('graphics')
        } else if (k === 'neon' && i) {
          const g = neonPresets[i]
          preview = `<i class="neon-option-sample" style="--neon-a:${g.color};--neon-b:${g.secondary ?? g.color};--neon-c:${g.tertiary ?? g.secondary ?? g.color}"></i>`
        } else preview = partDrawing(k, i, b.paint, b.accent)
        return `<button class="garage-option ${selected ? 'chosen' : ''}" data-act="pick.${k}:${i}" data-search="${safeText(name).toLowerCase()}" aria-pressed="${selected}" title="${safeText(name)}">
        <b class="tile-id">${pad(i + 1)}</b>${installed ? `<i class="installed" aria-label="Установлено">${icon('check')}</i>` : ''}
        <div class="part-art">${preview}</div><strong>${name}</strong>
        ${!this.free ? `<small>${installed ? 'Установлено' : money(prices[k])}</small>` : ''}</button>`
      })
      .join('')
    const edit =
      k === 'vinyl' && b.vinyl
        ? `<button data-act="unpackvinyl" ${canEditPreset(b) ? '' : 'disabled'} title="Перенести рисунок в редактируемые слои">На слои · ${editablePreset(b).length}</button>`
        : ''
    return `<div class="rail-caption"><h3>${choices[b[k]]} <small>${pad(b[k] + 1)} / ${pad(choices.length)}</small></h3>${edit}
      ${featureNotes[k] ? `<span class="feature-note">${featureNotes[k]}</span>` : ''}${search}</div>
      ${this.track(cards, options[k][0])}<p class="rail-empty" hidden>Совпадений нет</p>`
  }

  private studioBody(b: Build) {
    const presets = ['Заводской', 'Street', 'Circuit']
      .map((name, i) => `<button data-act="kit.${i}">${name}</button>`)
      .join('')
    const cards = aeroKits
      .map((kit, i) => {
        const available = this.allowed(i),
          active = (b.aero ?? 0) === i,
          installed = (this.c.build.aero ?? 0) === i
        return `<button class="garage-option ${active ? 'chosen' : ''}" data-act="aero.${i}" ${available ? '' : 'disabled'} aria-pressed="${active}">
        <strong>${available ? '' : icon('lock')}${kit.name}</strong><span>${kit.hint || 'Без дополнительных деталей'}</span>
        <small>${!available ? 'Победите лидера района' : installed ? '✓ Установлено' : this.free ? 'Доступно' : kit.price ? money(kit.price) : 'Бесплатно'}</small></button>`
      })
      .join('')
    return `<div class="rail-caption"><h3>Аэропакеты</h3><div class="quick-kits"><span>Быстрая сборка</span>${presets}</div></div>${this.track(cards, 'Аэропакеты', 'aero-options')}`
  }
  get selectedLayer() {
    const layers = this.draft.layers ?? []
    return layers[Math.min(this.layerIndex, layers.length - 1)]
  }
  get layerSurface(): Surface {
    return this.selectedLayer?.surface ?? 'both'
  }
  get layerCamera() {
    return this.layerSurface === 'both' ? 'left' : this.layerSurface
  }
  /** Input values are canonical percentages/degrees. Do not rewrite old layers
   * until the player actually edits the placement. */
  setLayerPlacement(values: Partial<Record<Coordinate, number>>) {
    const l = this.selectedLayer
    if (!l || this.tab !== 'style' || this.styleGroup !== 'graphics' || this.styleSection !== 'layers')
      return false
    const p = { ...effectivePlacement(l) }
    for (const [key, , min, max, , factor] of coordinates) {
      const value = values[key]
      if (value !== undefined && Number.isFinite(value))
        p[key] = Math.max(min, Math.min(max, Math.round(value))) / factor
    }
    this.comparing = false
    l.surface ??= 'both'
    l.placement = p
    return true
  }
  setLayerColor(value: string) {
    if (!this.selectedLayer || !/^#[0-9a-f]{6}$/i.test(value)) return false
    this.comparing = false
    this.selectedLayer.color = value.toLowerCase()
    return true
  }
  /** Diagram is an explicit normalized placement map, not a fake car render.
   * The actual result remains visible in the live 3D view to the right. */
  private layerMap(l: NonNullable<Build['layers']>[number]) {
    const surface = l.surface ?? 'both',
      p = effectivePlacement(l)
    const top = surface === 'hood' || surface === 'roof',
      rear = surface === 'rear'
    const profile = !top && !rear,
      sign = profile && surface !== 'right' ? -1 : 1
    const shape = top
      ? '<path d="M42 18 L238 18 Q265 20 270 32 L270 104 Q265 117 238 118 L42 118 Q18 117 10 101 L10 35 Q16 20 42 18Z"/><path d="M50 28V108 M230 28V108" class="map-detail"/>'
      : rear
        ? '<path d="M25 30 Q140 10 255 30 L268 96 L248 112 H32 L12 96Z"/><path d="M40 38H240 L248 62H32Z M22 84H82V98H22Z M198 84H258V98H198Z" class="map-detail"/>'
        : '<path d="M10 95 L12 66 Q17 56 60 51 L90 25 Q102 18 170 20 L208 48 Q255 52 267 67 L270 95 L250 103 H30Z"/><path d="M90 52 L112 27 H165 L196 52Z M143 27V52 M95 53V103 M200 53V103" class="map-detail"/><circle cx="55" cy="101" r="19" class="map-wheel"/><circle cx="224" cy="101" r="19" class="map-wheel"/>'
    return `<div class="placement-card"><div class="placement-caption"><span>КАРТА ПОВЕРХНОСТИ</span><b>${surfaceName(surface)}</b></div>
      <svg class="placement-map" data-placement-map tabindex="0" role="group" aria-label="Положение наклейки. Стрелки перемещают, Shift увеличивает шаг" viewBox="0 0 280 136"><title>${top ? 'Перед машины сверху' : surfaceName(surface)}</title>
        ${top ? '<text x="140" y="11" text-anchor="middle" class="map-label">ПЕРЕД ↑</text>' : ''}
        <g class="map-car" ${profile && surface === 'right' ? 'transform="translate(280 0) scale(-1 1)"' : ''}>${shape}</g>
        <g class="placement-grid"><rect x="16" y="16" width="248" height="104" rx="2"/><path d="M140 16V120 M16 68H264 M78 16V120 M202 16V120 M16 42H264 M16 94H264"/></g>
        <g data-placement-marker transform="translate(${140 + sign * p.u * 124},${68 - p.v * 52}) rotate(${-p.angle}) scale(${p.scale})">
          <rect x="-22" y="-14" width="44" height="28" rx="2" class="placement-marker-box"/>
          <g transform="scale(${l.mirror ? -1 : 1} 1)">${l.decal ? `<image href="${stickerThumbnail(l.decal) ?? ''}" x="-20" y="-10" width="40" height="20"/>` : `<g data-marker-fill fill="${l.color}" transform="scale(17 -9)">${(markShapes[l.motif] ?? []).map((poly) => `<polygon points="${poly.map((pt) => pt.join(',')).join(' ')}"/>`).join('')}</g>`}</g>
          <path d="M-25 0H-19 M19 0H25 M0-17V-11 M0 11V17" class="placement-handle"/>
        </g>
      </svg><div class="placement-axis"><span>${profile ? (surface === 'right' ? 'Зад' : 'Перед') : 'Лево'}</span><span>${profile ? (surface === 'right' ? 'Перед' : 'Зад') : 'Право'}</span></div>
      <p class="garage-hint">Перетащите рисунок или коснитесь карты. Результат — на 3D-машине. Вращение камеры: потяните саму машину.</p></div>`
  }
  syncLayerInputs(root: Element, except?: HTMLInputElement) {
    const l = this.selectedLayer
    if (!l) return
    const p = effectivePlacement(l),
      sign = !l.surface || l.surface === 'both' || l.surface === 'left' ? -1 : 1
    for (const [key, , , , , factor] of coordinates) {
      for (const field of root.querySelectorAll<HTMLInputElement>(`[data-layer-coordinate="${key}"]`))
        if (field !== except) field.value = String(Math.round(p[key] * factor))
    }
    root
      .querySelector('[data-placement-marker]')
      ?.setAttribute(
        'transform',
        `translate(${140 + sign * p.u * 124},${68 - p.v * 52}) rotate(${-p.angle}) scale(${p.scale})`,
      )
    root.querySelector('[data-marker-fill]')?.setAttribute('fill', l.color)
    const label = root.querySelector('#layer-color-label')
    if (label) label.textContent = l.color.toUpperCase()
    for (const swatch of root.querySelectorAll<HTMLButtonElement>('.vinyl-colors button')) {
      const active = swatch.style.getPropertyValue('--paint') === l.color
      swatch.classList.toggle('on', active)
      swatch.setAttribute('aria-pressed', String(active))
    }
  }
  private vinylEditAction(b: Build) {
    if (!b.vinyl) return ''
    const need = editablePreset(b).length,
      room = MAX_VINYL_LAYERS - (b.layers?.length ?? 0)
    return `<section class="garage-section"><div class="garage-section-heading"><h3>Редактировать готовый винил</h3><small>${need} сл.</small></div>
      <p class="garage-hint">Переносит выбранный рисунок в редактор: двигайте по кузову, вращайте, меняйте размер и цвет. Остальные слои сохраняются.${b.vinyl < 4 ? ' Заводские рисунки переводятся в близкую векторную раскраску.' : ''}</p>
      <button class="primary wide-btn" data-act="unpackvinyl" ${canEditPreset(b) ? '' : 'disabled'}>Разложить «${options.vinyl[b.vinyl + 1]}» на слои</button>${room < need ? `<p class="garage-hint">Освободите ещё ${need - room} сл. в редакторе.</p>` : ''}</section>`
  }
  private studioLayers(b: Build) {
    const layers = b.layers ?? [],
      li = Math.min(this.layerIndex, layers.length - 1),
      l = layers[li]
    const row = (act: string, label: string, disabled = false, current = false) =>
      `<button data-act="${act}" ${disabled ? 'disabled' : ''} class="${current ? 'chosen' : ''}"${act.startsWith('layer.') || act === 'layeredit.mirror' || act.startsWith('layerpicker.') ? ` aria-pressed="${current}"` : ''}>${label}</button>`
    const picker =
      l && this.motifMode
        ? `<section class="layer-picker">
      <div class="garage-section-heading"><h3>${this.motifMode === 'motif' ? 'Фигуры и винилы' : 'Готовые наклейки'}</h3>${row('layerpicker.close', 'Закрыть')}</div>
      <label class="catalog-search"><input type="search" data-catalog-search placeholder="Поиск…" aria-label="Поиск рисунка"></label>
      <div class="motif-grid" data-catalog>${
        this.motifMode === 'motif'
          ? marks
              .map(
                (name, i) =>
                  `<button data-search="${safeText(name).toLowerCase()}" data-act="layermotif.${i}" class="garage-option ${!l.decal && l.motif === i ? 'chosen' : ''}" aria-pressed="${!l.decal && l.motif === i}">${sample(i, l.color)}<strong>${name}</strong></button>`,
              )
              .join('')
          : options.sticker
              .slice(2)
              .map(
                (name, i) =>
                  `<button data-search="${safeText(name).toLowerCase()}" data-act="layerdecal.${i + 1}" class="garage-option ${l.decal === i + 1 ? 'chosen' : ''}" aria-pressed="${l.decal === i + 1}">${stickerSample(i + 1)}<strong>${name}</strong></button>`,
              )
              .join('')
      }</div>
      </section>`
        : ''
    if (picker) return picker
    return `<section class="garage-section vinyl-workshop"><div class="layer-stack"><div class="garage-section-heading"><h3>Редактор слоёв</h3><small>${layers.length} / ${MAX_VINYL_LAYERS}</small></div>
      <p class="garage-hint">${this.free ? 'Свободное размещение на кузове · бесплатно' : 'Новый или изменённый слой — 180 CR. Порядок и удаление бесплатно.'}</p>
      <div class="layer-tools"><button class="layer-add" data-act="addlayer" ${layers.length >= MAX_VINYL_LAYERS ? 'disabled' : ''}>+ Слой</button>${layers.length ? `<span>${li + 1} из ${layers.length}</span>` : ''}</div>
      <div class="vinyl-layers" aria-label="Слои от нижнего к верхнему">${layers.map((v, i) => `<button data-act="layer.${i}" aria-pressed="${li === i}" class="${li === i ? 'chosen' : ''}" title="${safeText(layerName(v))} · ${surfaceName(v.surface ?? 'both')}">${v.decal ? stickerSample(v.decal) : sample(v.motif, v.color)}<span><small>${i + 1} · ${surfaceName(v.surface ?? 'both')}</small><strong>${layerName(v)}</strong></span></button>`).join('')}</div>
      </div>${
        l
          ? `<div class="print-edit"><div class="layer-surface"><div class="layer-current"><div>${l.decal ? stickerSample(l.decal) : sample(l.motif, l.color)}<span><small>СЛОЙ ${li + 1}</small><strong>${layerName(l)}</strong></span></div><div class="layer-picker-tabs">${row('layerpicker.motif', 'Винил', false, this.motifMode === 'motif')}${row('layerpicker.sticker', 'Наклейка', false, this.motifMode === 'sticker')}</div></div>
      <div class="garage-section-heading"><h3>Поверхность</h3></div>
      <div class="surface-grid">${surfaces.map(([key, label]) => `<button data-act="layersurface.${key}" class="${(l.surface ?? 'both') === key ? 'chosen' : ''}" aria-pressed="${(l.surface ?? 'both') === key}">${label}</button>`).join('')}</div>
      ${this.layerMap(l)}</div><div class="layer-values">
      <div class="placement-fields">${coordinates
        .map(([key, label, min, max, step, factor, unit]) => {
          const val = Math.round(effectivePlacement(l)[key] * factor)
          return `<label class="placement-field"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-layer-coordinate="${key}" aria-label="${label}"><span class="placement-number"><input type="number" min="${min}" max="${max}" step="${step}" value="${val}" data-layer-coordinate="${key}" aria-label="${label}, точное значение"><small>${unit}</small></span></label>`
        })
        .join('')}</div>
      ${
        l.decal
          ? '<p class="garage-hint">Палитра готовой наклейки задана её рисунком.</p>'
          : `<div class="layer-paint"><label>Цвет слоя <input type="color" aria-label="Любой цвет слоя" value="${l.color}" data-layer-color></label><b id="layer-color-label">${l.color.toUpperCase()}</b></div>
      <div class="swatches vinyl-colors">${coatings.map((value, i) => `<button data-act="layercolor.${i}" aria-label="Цвет слоя ${value}" aria-pressed="${l.color === value}" style="--paint:${value}" class="${l.color === value ? 'on' : ''}"></button>`).join('')}</div>`
      }
      <div class="studio-buttons layer-actions">${row('layeredit.center', 'В центр')}${row('layeredit.mirror', 'Зеркально', false, !!l.mirror)}${row('layeredit.copy', 'Копия', layers.length >= MAX_VINYL_LAYERS)}${row('layeredit.down', 'Ниже', li < 1)}${row('layeredit.up', 'Выше', li >= layers.length - 1)}${row('layeredit.delete', 'Удалить')}</div></div></div>`
          : '<div class="layer-empty"><strong>Начните с нового слоя</strong><p>Выберите рисунок, поверхность и свободно разместите его на кузове.</p></div>'
      }
    </section>`
  }
  private studioDesigns(b: Build) {
    const slot = this.designSlot,
      designs = this.c.p.designs?.[b.id]
    return `<section class="garage-section"><div class="garage-section-heading"><h3>Проекты внешности</h3><small>3 слота</small></div>
      <p class="garage-hint">${this.free ? 'Запишите до трёх проектов для этой машины. Примерка и установка бесплатны.' : 'Запись и примерка бесплатны. Установка оплачивает только различия с текущим видом.'}</p>
      <div class="garage-option-grid">${[0, 1, 2].map((i) => `<button class="garage-option ${i === slot ? 'chosen' : ''}" data-act="designslot.${i}" aria-pressed="${i === slot}"><strong>Проект ${i + 1}</strong><small>${designs?.[i] ? 'Записан' : 'Пустой'}</small></button>`).join('')}</div>
      <div class="studio-buttons"><button data-act="savedesign">${designs?.[slot] ? 'Перезаписать' : 'Записать'}</button><button data-act="loaddesign" ${designs?.[slot] ? '' : 'disabled'}>Примерить</button></div>
      </section>
      <section class="plate-edit"><label for="registration">Номерной знак <small><span id="plate-count">${b.plate.length}</span> / 8 · бесплатно</small></label>
      <div><input id="registration" type="text" data-plate maxlength="8" value="${safeText(b.plate)}" placeholder="NS07" aria-describedby="plate-help" autocomplete="off" spellcheck="false" autocapitalize="characters"><button data-act="stockplate" title="Вернуть заводской номер">Сток</button></div>
      <small id="plate-help">Русские и латинские буквы, цифры</small></section>`
  }
  private paint(b: Build) {
    const targets = (['paint', 'accent'] as const)
      .map(
        (k, i) =>
          `<div class="paint-target ${k === this.paintTarget ? 'chosen' : ''}"><button data-act="color.${k}" aria-pressed="${k === this.paintTarget}">${i ? 'Акцент' : 'Кузов'} ${this.free || b[k] === this.c.build[k] ? '' : money(prices[k])}</button>
        <input type="color" aria-label="${i ? 'Цвет акцента' : 'Цвет кузова'}" value="${b[k]}" data-color="${k}"></div>`,
      )
      .join('')
    const swatches = palette
      .map(
        (v, i) =>
          `<button data-act="swatch.${i}" aria-label="${v}" aria-pressed="${b[this.paintTarget] === v}" class="garage-option ${b[this.paintTarget] === v ? 'chosen' : ''}">
        <i class="lacquer" style="--paint:${v}"></i><strong>${v.toUpperCase()}</strong></button>`,
      )
      .join('')
    return `<div class="rail-caption"><h3>${b[this.paintTarget].toUpperCase()}</h3>${targets}</div>${this.track(swatches, 'Палитра', 'palette')}`
  }

  get styleCamera(): string {
    if (this.styleGroup === 'graphics' && this.styleSection === 'layers') return this.layerCamera
    if (this.styleGroup === 'designs') return 'rear'
    const key = styleSections[this.styleGroup]?.find((s) => s.id === this.styleSection)?.keys[0]
    return key ?? (this.styleGroup === 'lights' ? 'neon' : 'overview')
  }

  private style(b: Build) {
    const group = styleGroups.find((g) => g.id === this.styleGroup)!
    const sections = styleSections[this.styleGroup]
    const section = sections?.find((s) => s.id === this.styleSection) ?? sections?.[0]
    const tabs = sections
      ? `<nav class="garage-subnav" aria-label="Детали">${sections
          .map(
            ({ id, label }) =>
              `<button data-act="stylesection.${id}" class="${section?.id === id ? 'chosen' : ''}" aria-pressed="${section?.id === id}">${label}</button>`,
          )
          .join('')}</nav>`
      : ''
    const key = (section?.keys ?? group.keys)[0]
    const cards = key
      ? this.featureChoices(b, key)
      : section?.id === 'kits'
        ? this.studioBody(b)
        : section?.id === 'palette'
          ? this.paint(b)
          : group.id === 'designs'
            ? `<div class="project-shelf">${this.studioDesigns(b)}</div>`
            : `<div class="layer-shelf">${this.studioLayers(b)}${this.vinylEditAction(b)}</div>`
    return tabs + cards
  }
  private upgrades(b: Build) {
    const m = tune(b)
    const group = partGroups.find(({ id }) => id === this.partGroup) ?? partGroups[0]
    return `<div class="performance-summary">${summary(b)}</div>
    ${this.free ? '' : '<p class="garage-hint">Следующий уровень устанавливается сразу после покупки.</p>'}<div class="garage-parts">
    ${group.keys
      .map((k) => {
        const price = cost(b, k),
          affordable = this.c.p.credits >= price
        const delta = price
          ? compareParts(b, k)
              .map(
                (row) =>
                  `<li><span>${row.name}</span><b>${row.before} → <strong>${row.after}</strong> ${row.unit}</b></li>`,
              )
              .join('')
          : ''
        return `<article class="garage-part"><div class="garage-part-top"><div><h3>${parts[k]}</h3><p>${benefits[k]}</p></div><span class="garage-part-level" aria-label="Уровень ${b.mods[k]} из 3"><b>${b.mods[k]}</b> / 3<span class="tiers">${[0, 1, 2].map((i) => `<i class="${i < b.mods[k] ? 'on' : ''}"></i>`).join('')}</span></span></div>
        ${delta ? `<ul class="garage-part-stats">${delta}</ul>` : ''}
        ${this.free ? `<div class="garage-option-grid free-levels" aria-label="Уровень ${parts[k]}">${[0, 1, 2, 3].map((level) => `<button class="garage-option ${b.mods[k] === level ? 'chosen' : ''}" data-act="freelevel.${k}:${level}" aria-pressed="${b.mods[k] === level}"><strong>${level === 0 ? 'Сток' : 'Уровень ' + level}</strong></button>`).join('')}</div>` : `<button class="garage-part-buy" data-act="upgrade.${k}" ${!price || !affordable ? 'disabled' : ''}>${!price ? 'Установлен максимум' : !affordable ? 'Нужно ' + money(price) : 'Улучшить · ' + money(price)}</button>`}</article>`
      })
      .join('')}
    ${
      group.id === 'drive'
        ? `<section class="gear-box garage-part"><div class="garage-section-heading"><h3>Передаточные числа</h3><small>Бесплатно</small></div>
    <button class="line" data-act="ratio">Главная пара <b>×${b.ratio.toFixed(2)}　›</b></button>
    <div class="gears">${m.gears.map((v, i) => `<div><label>${i + 1}</label><button data-act="down.${i}" aria-label="Удлинить передачу ${i + 1}">−</button><b>${v.toFixed(2)}</b><button data-act="up.${i}" aria-label="Укоротить передачу ${i + 1}">+</button></div>`).join('')}</div>
    <button data-act="factory" class="ghost wide-btn">Заводские передачи</button>
    <p class="fine">Большее передаточное число усиливает тягу на колёсах. Настройка бесплатна.</p></section>`
        : ''
    }</div>`
  }
  bar() {
    if (!this.free && this.tab !== 'style') return ''
    const price = this.price,
      credits = this.c.p.credits
    const disabled =
      !this.changed || this.comparing || !this.allowed(this.draft.aero) || (!this.free && price > credits)
    const status = this.comparing
      ? 'Показана текущая сборка'
      : this.changed
        ? 'Изменения в проекте'
        : 'Сборка сохранена'
    const balance = this.free ? 'Бесплатно' : money(price)
    return `<div class="purchase">
      <div class="garage-help">${this.tab === 'parts' || this.styleSection === 'layers' || this.styleGroup === 'designs' ? '' : '<kbd>←</kbd><kbd>→</kbd> Выбор　'}${this.tab === 'shop' ? '' : '<kbd>Q</kbd><kbd>E</kbd> Раздел　'}<kbd>F</kbd> Осмотр</div>
      <div class="purchase-status" aria-live="polite"><small>${!this.free && price > credits ? 'Не хватает ' + money(price - credits) : status}</small>
        <strong>${balance}</strong>${this.free || credits < price ? '' : `<span>Остаток ${money(credits - price)}</span>`}</div>
      <div class="purchase-actions">
        <button data-act="revert" ${this.changed ? '' : 'disabled'}>Сбросить</button>
        <button class="compare" data-act="compare" aria-pressed="${this.comparing}" ${this.changed ? '' : 'disabled'}>${garageIcon('compare')}${this.comparing ? 'К проекту' : 'Сравнить'}</button>
        <button class="primary" data-act="apply" ${disabled ? 'disabled' : ''}>${this.free ? 'Сохранить' : 'Установить'} ${icon('go')}</button>
      </div></div>`
  }

  details = false
  pins = true
  angles = false
  private markers() {
    if (!this.pins || this.tab !== 'style' || this.styleSection === 'layers') return ''
    const marks = [
      ['wheels', 'Диски'],
      ['paint', 'Окраска'],
      ['wing', 'Спойлер'],
      ['body', 'Перед'],
    ]
    return marks
      .map(([key, label]) => {
        const current =
          key === 'wing'
            ? this.styleCamera === 'wing'
            : key === 'body'
              ? this.styleCamera === 'front'
              : this.styleGroup === key
        return `<button class="garage-pin ${current ? 'chosen' : ''}" aria-label="${label}" data-act="pin.${key}" data-pin="${key}" hidden>
        <span>${label}</span><i>${garageIcon(key)}</i></button>`
      })
      .join('')
  }

  panel(returning = false) {
    const b = this.draft,
      m = tune(b),
      p = this.c.p
    const mode = this.lobby ? 'Для лобби' : this.free ? 'Свободный тюнинг' : 'Карьера'
    const mainTab = (key: string, label: string) =>
      `<button data-act="tab.${key}" class="${this.tab === key ? 'chosen' : ''}" aria-pressed="${this.tab === key}">${label}</button>`
    const groups = this.tab === 'style' ? styleGroups : this.tab === 'parts' ? partGroups : []
    const current = this.tab === 'parts' ? this.partGroup : this.styleGroup
    const nav = groups.length
      ? `<nav class="garage-style-nav" aria-label="Категории">${groups
          .map(
            ({ id, name }) =>
              `<button class="${id === current ? 'chosen' : ''}" aria-pressed="${id === current}" data-act="${this.tab === 'style' ? 'stylegroup' : 'partgroup'}.${id}">${this.tab === 'style' ? garageIcon(id) : ''}${name}</button>`,
          )
          .join('')}</nav>`
      : ''
    const camera = `<div class="garage-tools">
      <button data-act="light" title="Сменить площадку" aria-label="${this.night ? 'Цех' : 'Ночь'}">${garageIcon(this.night ? 'light' : 'moon')}<span>${this.night ? 'Цех' : 'Ночь'}</span></button>
      <button data-act="photomode" title="Фоторежим" aria-label="Фоторежим">${icon('photo')}</button>
      <button data-act="inspect" title="${this.inspect ? 'Гараж' : 'Осмотр'}" aria-label="${this.inspect ? 'Гараж' : 'Осмотр'}">${icon('full')}${this.inspect ? 'Гараж' : ''}</button></div>`
    const angles = `<div class="garage-views">${!this.inspect && this.tab === 'style' ? `<button title="Метки деталей" data-act="pins" aria-label="Метки деталей" aria-pressed="${this.pins}">${icon('target')}</button>` : ''}
      <button data-act="angles" title="Ракурсы" aria-label="Ракурсы" aria-expanded="${this.angles}">${garageIcon('angle')}</button>
      ${
        this.angles
          ? `<div class="view-list">${[
              ['overview', 'Общий вид'],
              ['front', 'Спереди'],
              ['side', 'Профиль'],
              ['rear', 'Сзади'],
              ['cabin', 'Салон'],
              ['seats', 'Кресла'],
            ]
              .map(([key, label]) => `<button data-act="angle.${key}">${label}</button>`)
              .join('')}</div>`
          : ''
      }</div>`
    if (this.inspect)
      return `<div class="workbench inspecting"><div class="bench-head"><button data-act="snapshot">Сохранить фото</button>${camera}</div>${angles}</div>`
    const body =
      this.tab === 'shop' ? this.collection(b) : this.tab === 'style' ? this.style(b) : this.upgrades(b)
    const exit = returning ? 'На дорогу' : this.lobby ? 'В лобби' : 'Меню'
    return `<div class="workbench" data-tab="${this.tab}">
      <div class="bench-head"><button class="bench-logo" data-act="${returning ? 'street' : 'home'}" aria-label="${exit}" title="${exit}">${icon('back')}<i></i><span>NIGHTSHIFT</span></button>
        <nav class="bench-tabs" aria-label="Разделы гаража">${this.lobby ? '' : mainTab('shop', this.free ? 'Машины' : 'Автосалон')}${mainTab('style', 'Внешность')}${mainTab('parts', 'Техника')}</nav>
        <div class="bench-balance">${this.free ? mode : money(p.credits) + ' · ' + p.rep + ' RP'}</div>${camera}</div>
      ${nav}
      <div class="bench-view">
        <div class="bench-name"><small>${category[m.shape]}　/　${pad(b.id + 1)}</small><h2>${m.name}</h2><b>${m.drive}　·　${m.hp} Л.С.</b>${this.free ? '' : `<div class="mobile-credits">${money(p.credits)} · ${p.rep} RP</div>`}</div>
        ${angles}
      </div>
      ${this.markers()}
      <div class="shop garage-shell"><div class="shop-body">${body}</div>${this.bar()}</div>
    </div>`
  }
  act(act: string, arg: string) {
    if (this.lobby && (['browse', 'model', 'buy'].includes(act) || (act === 'tab' && arg === 'shop')))
      return false
    const c = this.c,
      b = this.draft,
      p = c.p
    if (act === 'angles' || act === 'pins' || act === 'details') {
      this[act] = !this[act]
      return true
    }
    if (act === 'pin') {
      if (this.tab !== 'style' || !['wing', 'body', 'wheels', 'paint'].includes(arg)) return false
      this.styleGroup = arg === 'paint' || arg === 'wheels' ? arg : 'body'
      this.styleSection =
        arg === 'paint' ? 'palette' : arg === 'wheels' ? 'rims' : arg === 'wing' ? 'wing' : 'front'
      this.angles = this.comparing = false
      this.motifMode = undefined
      return true
    }
    let ok = true
    if (act === 'compare' && (this.tab === 'style' || this.free) && this.changed) {
      this.comparing = !this.comparing
      return true
    }
    if (act === 'light') {
      this.night = !this.night
      return true
    }
    if (this.comparing && act === 'apply') return false
    if (act !== 'inspect') this.comparing = false
    if (this.free) {
      if (act === 'apply') {
        if (!this.changed || !this.allowed(b.aero) || !this.free.save(b)) return false
        p.cars[p.cars.findIndex((d) => d.id === b.id)] = structuredClone(b)
        this.draft = structuredClone(c.build)
        return true
      }
      if (act === 'revert') {
        this.draft = structuredClone(c.build)
        return true
      }
      if (act === 'freelevel') {
        const [raw, val] = arg.split(':')
        const k = raw as Upgrade,
          level = Number(val)
        if (
          this.tab !== 'parts' ||
          !Object.hasOwn(parts, k) ||
          !Number.isInteger(level) ||
          level < 0 ||
          level > 3
        )
          return false
        b.mods[k] = level
        return true
      }
      if (act === 'up' || act === 'down') {
        fitGear(b, +arg, act === 'up' ? 1 : -1)
        return true
      }
      if (act === 'factory') {
        b.ratio = 1
        b.gearing.fill(1)
        return true
      }
      if (act === 'ratio') {
        b.ratio = b.ratio >= 1.1 ? 0.9 : +(b.ratio + 0.05).toFixed(2)
        return true
      }
      if (act === 'buy' || act === 'repair' || act === 'upgrade') return false
    }
    switch (act) {
      case 'designslot':
      case 'savedesign':
      case 'loaddesign':
      case 'aero':
      case 'layer':
      case 'addlayer':
      case 'unpackvinyl':
      case 'layermotif':
      case 'layerdecal':
      case 'layersurface':
      case 'layerpicker':
      case 'layercolor':
      case 'layeredit': {
        if (this.tab !== 'style' || b.id !== c.build.id) return false
        const n = Number(arg)
        if (act === 'aero') {
          if (!Number.isInteger(n) || !this.allowed(n)) return false
          if (n) b.aero = n
          else delete b.aero
          return true
        }
        if (act === 'designslot') {
          if (!Number.isInteger(n) || n < 0 || n >= 3) return false
          this.designSlot = n
          return true
        }
        if (act === 'savedesign') {
          if (!this.allowed(b.aero)) return false
          p.designs ??= {}
          const rows = (p.designs[b.id] ??= [null, null, null])
          const design = snapshot(b)
          if (this.free && !this.free.saveDesign(b.id, this.designSlot, design)) return false
          rows[this.designSlot] = design
          return true
        }
        if (act === 'loaddesign') {
          const d = p.designs?.[b.id]?.[this.designSlot]
          if (!d || !this.allowed(d.aero)) return false
          applyDesign(b, d)
          this.layerIndex = 0
          return true
        }
        if (act === 'unpackvinyl') {
          if (!unpackVinyl(b)) return false
          this.styleGroup = 'graphics'
          this.styleSection = 'layers'
          this.layerIndex = 0
          this.motifMode = undefined
          this.comparing = false
          return true
        }
        const layers = b.layers ?? []
        if (act === 'addlayer') {
          if (layers.length >= MAX_VINYL_LAYERS) return false
          this.motifMode = undefined
          this.layerIndex = layers.length
          b.layers = [...layers, newLayer(layers.length)]
          return true
        }
        if (act === 'layer') {
          if (!Number.isInteger(n) || !layers[n]) return false
          this.layerIndex = n
          this.motifMode = undefined
          return true
        }
        if (act === 'layerpicker') {
          this.motifMode =
            arg === 'motif' || arg === 'sticker' ? (this.motifMode === arg ? undefined : arg) : undefined
          return true
        }
        const li = Math.min(this.layerIndex, layers.length - 1),
          l = layers[li]
        if (!l) return false
        if (act === 'layermotif') {
          if (!Number.isInteger(n) || !marks[n]) return false
          l.motif = n
          delete l.decal
          this.motifMode = undefined
          return true
        }
        if (act === 'layerdecal') {
          if (!Number.isInteger(n) || n < 1 || n >= options.sticker.length - 1) return false
          l.decal = n
          this.motifMode = undefined
          return true
        }
        if (act === 'layersurface') {
          if (!surfaces.some(([key]) => key === arg)) return false
          l.placement = { ...effectivePlacement(l) }
          l.surface = arg as Surface
          return true
        }
        if (act === 'layercolor') {
          if (!Number.isInteger(n) || !coatings[n]) return false
          l.color = coatings[n]
          return true
        }
        if (arg === 'center') {
          this.setLayerPlacement({ u: 0, v: 0 })
        } else if (arg === 'mirror') {
          if (l.mirror) delete l.mirror
          else l.mirror = true
        } else if (arg === 'copy') {
          if (layers.length >= MAX_VINYL_LAYERS) return false
          const copy = structuredClone(l)
          layers.splice(li + 1, 0, copy)
          this.layerIndex = li + 1
        } else if (arg === 'delete') {
          layers.splice(li, 1)
          if (!layers.length) delete b.layers
          this.layerIndex = Math.max(0, Math.min(li, layers.length - 1))
        } else if (arg === 'down' || arg === 'up') {
          const to = li + (arg === 'up' ? 1 : -1)
          if (!layers[to]) return false
          ;[layers[li], layers[to]] = [layers[to], layers[li]]
          this.layerIndex = to
        } else if (arg === 'motif') l.motif = (l.motif + 1) % marks.length
        else if (arg === 'color') l.color = coatings[(coatings.indexOf(l.color) + 1) % coatings.length]
        else {
          const limits = { slide: [-4, 4], rise: [-2, 2], size: [0, 3], angle: [-3, 3] } as const
          const key = arg.slice(0, -1) as keyof typeof limits,
            bounds = limits[key],
            d = arg.slice(-1)
          if (!bounds || !['+', '-'].includes(d)) return false
          const next = Math.min(bounds[1], Math.max(bounds[0], l[key] + (d === '+' ? 1 : -1)))
          l[key] = next
          // Legacy step action retained for existing callers.
          delete l.placement
        }
        return true
      }
      case 'stockplate':
        b.plate = ''
        return true
      case 'kit': {
        if (this.tab !== 'style' || b.id !== c.build.id || !['0', '1', '2'].includes(arg)) return false
        delete b.aero
        const factory = stock(b.id)
        for (const k of ['wing', 'front', 'rear', 'skirts', 'body'] as const)
          b[k] =
            arg === '0'
              ? factory[k]
              : k === 'body'
                ? Number(arg === '2')
                : Math.min(+arg, variants(b.id, k) - 1)
        return true
      }
      case 'partgroup':
        if (this.tab !== 'parts' || !partGroups.some(({ id }) => id === arg)) return false
        this.partGroup = arg
        return true
      case 'stylegroup':
        if (this.tab !== 'style' || !styleGroups.some(({ id }) => id === arg)) return false
        if (this.styleGroup !== arg) {
          this.motifMode = undefined
          this.styleGroup = arg as StyleGroup
          this.styleSection = styleSections[this.styleGroup]?.[0]?.id ?? ''
        }
        return true
      case 'stylesection':
        if (this.tab !== 'style' || !styleSections[this.styleGroup]?.some(({ id }) => id === arg))
          return false
        this.styleSection = arg
        this.motifMode = undefined
        return true
      case 'tab':
        this.angles = this.details = false
        if (!['shop', 'style', 'parts'].includes(arg)) return false
        if (this.tab === arg) return true
        this.tab = arg
        this.layerIndex = 0
        if (this.free) return true
        break
      case 'inspect':
        this.angles = false
        this.inspect = !this.inspect
        return true
      case 'model':
      case 'browse': {
        const id = act === 'model' ? Number(arg) : (b.id + Number(arg) + models.length) % models.length
        if (this.tab !== 'shop' || !Number.isInteger(id) || !models[id]) return false
        if (this.free) {
          if (b.id === id) return true
          if (this.changed) return false
          // Selection is independent of the career's car and police state.
          p.car = id
          this.free.select(id)
          this.layerIndex = this.designSlot = 0
        }
        this.draft = structuredClone(p.cars.find((a) => a.id === id) ?? stock(id))
        return true
      }
      case 'buy':
        ok = c.select(b.id)
        break
      case 'color':
        this.paintTarget = arg === 'paint' ? 'paint' : 'accent'
        return true
      case 'swatch':
        if (!this.tab || this.tab !== 'style' || !palette[+arg]) return false
        b[this.paintTarget] = palette[+arg]
        return true
      case 'pick':
      case 'style': {
        if (this.tab !== 'style' || b.id !== c.build.id) return false
        const [raw, value] = arg.split(':')
        const k = raw as Feature
        if (!features.includes(k)) return false
        const next = act === 'style' ? (b[k] + 1) % variants(b.id, k) : Number(value)
        if (!Number.isInteger(next) || next < 0 || next >= variants(b.id, k)) return false
        b[k] = next
        return true
      }
      case 'upgrade':
        ok = c.improve(arg as Upgrade)
        break
      case 'revert':
        this.draft = structuredClone(c.build)
        this.layerIndex = 0
        this.motifMode = undefined
        return true
      case 'apply':
        if (b.id !== c.build.id || this.tab !== 'style' || !this.allowed(b.aero)) return false
        ok = c.pay(this.price, () => {
          applyDesign(c.build, snapshot(b))
        })
        break
      case 'repair':
        ok = c.fix()
        break
      case 'up':
      case 'down':
        fitGear(c.build, +arg, act === 'up' ? 1 : -1)
        break
      case 'factory':
        c.build.ratio = 1
        c.build.gearing.fill(1)
        break
      case 'ratio':
        c.build.ratio = c.build.ratio >= 1.1 ? 0.9 : +(c.build.ratio + 0.05).toFixed(2)
        break
    }
    if (ok) this.draft = structuredClone(c.build)
    return ok
  }
}
