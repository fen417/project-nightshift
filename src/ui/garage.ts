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
  compareParts,
  hasStyleChange,
  installCost,
  snapshot,
} from '../../shared/garageStudio'
import { hasCrewReward } from '../careerKings'
import { type Career, cost, repair } from '../career'
import type { FreeGarage } from '../profiles/freeGarage'
import { liveries, maxed, maxFreeParts, rollFreeBuild } from '../profiles/workshopRoll'
import { PrintEditor } from './printEditor'
import { aftermarketRim } from '../rendering/rimDesign'
import { icon, money, pad } from './icons'
import { policeCompact } from './policeDossier'
import { canSwitchPoliceCar } from '../policeCareer'

const safeText = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  )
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
  { id: 'graphics', name: 'Графика', hint: 'Наклейки · винил · стёкла', keys: [] },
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
}

const featureNotes: Partial<Record<Feature, string>> = {
  neon: 'Выберите оттенок или эффект. В ночной мастерской сразу видно подсветку.',
  compound: 'Sport — сбалансированно; низкий профиль — сухая дорога, Touring — дождь.',
}
const category = {
  coupe: 'Спорткупе',
  hatch: 'Хетчбэк',
  yarix: 'Городской хетчбэк',
  volf: 'Высокий хетчбэк',
  verto: 'Семиместный компактвэн',
  kaddy: 'Минивэн 1.6 D · DSG',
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
  kaddy:
    'Семь мест, сдвижные двери и тяговитый дизель. Семиступенчатая DSG быстро переключается при разгоне. Длинная база помогает держать курс на прямой.',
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
  readonly editor = new PrintEditor()
  get printing() { return this.tab === 'style' && this.styleGroup === 'graphics' && !this.inspect }
  private lastLivery = -1
  get rollName() { return liveries[this.lastLivery]?.name }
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
        else if (k === 'neon' && i) {
          const g = neonPresets[i]
          preview = `<i class="neon-option-sample" style="--neon-a:${g.color};--neon-b:${g.secondary ?? g.color};--neon-c:${g.tertiary ?? g.secondary ?? g.color}"></i>`
        } else preview = partDrawing(k, i, b.paint, b.accent)
        return `<button class="garage-option ${selected ? 'chosen' : ''}" data-act="pick.${k}:${i}" data-search="${safeText(name).toLowerCase()}" aria-pressed="${selected}" title="${safeText(name)}">
        <b class="tile-id">${pad(i + 1)}</b>${installed ? `<i class="installed" aria-label="Установлено">${icon('check')}</i>` : ''}
        <div class="part-art">${preview}</div><strong>${name}</strong>
        ${!this.free ? `<small>${installed ? 'Установлено' : money(prices[k])}</small>` : ''}</button>`
      })
      .join('')
    return `<div class="rail-caption"><h3>${choices[b[k]]} <small>${pad(b[k] + 1)} / ${pad(choices.length)}</small></h3>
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
    if (this.styleGroup === 'graphics') return this.editor.camera(this.draft)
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
            : ''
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
      <div class="garage-help">${this.tab === 'parts' || this.printing || this.styleGroup === 'designs' ? '' : '<kbd>←</kbd><kbd>→</kbd> Выбор　'}${this.tab === 'shop' ? '' : '<kbd>Q</kbd><kbd>E</kbd> Раздел　'}<kbd>F</kbd> Осмотр</div>
      <div class="purchase-status" aria-live="polite"><small>${!this.free && price > credits ? 'Не хватает ' + money(price - credits) : status}</small>
        <strong>${balance}</strong>${this.free || credits < price ? '' : `<span>Остаток ${money(credits - price)}</span>`}</div>
      <div class="purchase-actions">
        <button data-act="revert" ${this.changed ? '' : 'disabled'}>Сбросить</button>
        ${this.printing ? '' : `<button class="compare" data-act="compare" aria-pressed="${this.comparing}" ${this.changed ? '' : 'disabled'}>${garageIcon('compare')}${this.comparing ? 'К проекту' : 'Сравнить'}</button>`}
        <button class="primary" data-act="apply" ${disabled ? 'disabled' : ''}>${this.free ? 'Сохранить' : 'Установить'} ${icon('go')}</button>
      </div></div>`
  }

  details = false
  pins = true
  angles = false
  private markers() {
    if (!this.pins || this.tab !== 'style' || this.printing) return ''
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
              ...(m.shape === 'kaddy' || m.shape === 'sport' || m.shape === 'sedan' ? [
                ['driver', 'За рулём'], ['passenger', 'Пассажир'], ['panel', 'Панель'],
                ['console', 'Консоль'], ['door', m.shape === 'kaddy' ? 'Клавиши' : 'Дверь'],
              ] : []),
              ...(m.shape === 'kaddy' ? [['seats', '7 мест'], ['slide', 'Открыть двери']] : [['seats', 'Кресла']]),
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
    const header = `<div class="workbench${this.printing ? ' printing' : ''}" data-tab="${this.tab}">
      <div class="bench-head"><button class="bench-logo" data-act="${returning ? 'street' : 'home'}" aria-label="${exit}" title="${exit}">${icon('back')}<i></i><span>NIGHTSHIFT</span></button>
        <nav class="bench-tabs" aria-label="Разделы гаража">${this.lobby ? '' : mainTab('shop', this.free ? 'Машины' : 'Автосалон')}${mainTab('style', 'Внешность')}${mainTab('parts', 'Техника')}</nav>
        <div class="bench-balance">${this.free ? mode : money(p.credits) + ' · ' + p.rep + ' RP'}</div>${camera}</div>
      ${this.free && nav ? `<div class="bench-free-nav">${nav}<div class="bench-free-actions" aria-label="Быстрая сборка">
        ${this.tab === 'parts' ? `<button data-act="freemax" title="Все 10 технических улучшений до уровня 3. Настройка передач сохранится." ${maxed(b) ? 'disabled' : ''}>Всё на максимум</button>` : ''}
        <button data-act="freeroll" title="Случайный стиль из ${liveries.length}: кузов, диски, неон и наклейки. Технические параметры не меняются.">Случайная внешность</button></div></div>` : nav}`
    if (this.printing) return header + this.editor.markup(b) + `<div class="shop garage-shell">${this.bar()}</div></div>`
    return `${header}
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
      return true
    }
    let ok = true
    if (act === 'compare' && !this.printing && (this.tab === 'style' || this.free) && this.changed) {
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
      if (act === 'freemax' && this.tab === 'parts' && b.id === c.build.id) {
        maxFreeParts(b)
        return true
      }
      if (act === 'freeroll' && (this.tab === 'parts' || this.tab === 'style') && b.id === c.build.id) {
        this.lastLivery = rollFreeBuild(b, this.lastLivery)
        this.editor.reset()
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
      case 'freemax':
      case 'freeroll':
        return false
      case 'designslot':
      case 'savedesign':
      case 'loaddesign':
      case 'aero': {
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
          this.editor.reset()
          return true
        }
        return false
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
          this.styleGroup = arg as StyleGroup
          this.styleSection = styleSections[this.styleGroup]?.[0]?.id ?? ''
        }
        return true
      case 'stylesection':
        if (this.tab !== 'style' || !styleSections[this.styleGroup]?.some(({ id }) => id === arg))
          return false
        this.styleSection = arg
        return true
      case 'tab':
        this.angles = this.details = false
        if (!['shop', 'style', 'parts'].includes(arg)) return false
        if (this.tab === arg) return true
        this.tab = arg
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
          this.designSlot = 0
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
        this.editor.reset()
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
