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
  snapshot,
} from '../../shared/garageStudio'
import { hasCrewReward } from '../careerKings'
import { type Career, cost, repair } from '../career'
import type { FreeGarage } from '../profiles/freeGarage'
import { icon, money, pad } from './icons'
import { policeCompact } from './policeDossier'
import { canSwitchPoliceCar, wantedVehicle } from '../policeCareer'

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
    { id: 'front', label: 'Перед', keys: ['front', 'hood'] },
    { id: 'rear', label: 'Зад', keys: ['rear', 'wing'] },
    { id: 'side', label: 'Профиль', keys: ['skirts', 'body', 'height', 'roof'] },
  ],
  graphics: [
    { id: 'vinyl', label: 'Винилы', keys: ['vinyl'] },
    { id: 'sticker', label: 'Наклейки', keys: ['sticker'] },
    { id: 'layers', label: 'Редактор слоёв', keys: [] },
  ],
}

const featureNotes: Partial<Record<Feature, string>> = {
  neon: 'Выберите оттенок или эффект. В ночной мастерской сразу видно подсветку.',
  vinyl: 'Базовая графика кузова. Дополнительные слои можно добавить ниже.',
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
  brakes: 'Замедление',
  diff: 'Тяга в повороте',
  weight: 'Снижение массы',
}
const summary = (b: Build) => {
  const m = tune(b)
  return `<div class="gmetrics"><span>Мощность <b>${m.hp} л. с.</b></span><span>Момент <b>${Math.round(m.nm)} Н·м</b></span><span>Масса <b>${Math.round(m.kg)} кг</b></span><span>Предел <b>${Math.round(m.max)} км/ч</b></span></div>`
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
  designSlot = 0
  private allowed(aero = 0) {
    const kit = aeroKits[aero]
    return !!kit && (!!this.free || !kit.reward || hasCrewReward(this.c.p, kit.reward))
  }
  get preview() {
    return this.comparing ? structuredClone(this.c.build) : this.draft
  }
  paintTarget: 'paint' | 'accent' = 'paint'
  constructor(public c: Career, public readonly free?: FreeGarage) {
    this.draft = structuredClone(c.build)
  }
  get price() {
    return this.free ? 0 : installCost(this.c.build, this.draft)
  }
  get changed() {
    return this.free ? JSON.stringify(this.c.build) !== JSON.stringify(this.draft) : hasStyleChange(this.c.build, this.draft)
  }
  private collection(b: Build) {
    const m = tune(b),
      p = this.c.p,
      owned = this.c.owned(b.id),
      switchBlocked = !canSwitchPoliceCar(p, b.id),
      wanted = wantedVehicle(p)
    const wear = b.wear
      .map((v, i) =>
        v > 0.01 ? ['Спереди', 'Сзади', 'Слева', 'Справа'][i] + ' ' + Math.round(v * 100) + '%' : '',
      )
      .filter(Boolean)
    return `<div class="switch"><button aria-label="Предыдущая машина" data-act="browse.-1">${icon('back')}</button><span>${pad(b.id + 1)} / ${pad(models.length)}</span><button aria-label="Следующая машина" data-act="browse.1">${icon('go')}</button></div>
    <div class="garage-section-heading"><h3>Автопарк</h3><small>${this.free ? 'Все ' + models.length + ' открыты' : p.cars.length + ' / ' + models.length + ' в гараже'}</small></div>
    <div class="garage-models" aria-label="Автомобили">${models
      .map((car, id) => {
        const active = p.car === id
        const status = active
          ? 'Активна'
          : this.free ? 'Доступна'
          : this.c.owned(id)
            ? 'В гараже'
            : p.rep < car.rep
              ? car.rep + ' RP'
              : money(car.price)
        return `<button class="garage-model ${id === b.id ? 'chosen' : ''}" data-act="model.${id}" aria-pressed="${id === b.id}"><strong>${car.name}</strong><small>${status}</small></button>`
      })
      .join('')}</div>
    ${this.free ? '<p class="garage-hint">Свободная мастерская: любая машина и любые детали без ограничений. Сборки сохраняются отдельно для сетевых гонок.</p>' : policeCompact(p, b.id, true)}
    <p class="fine factory-note"><b>Характер заводской модели.</b> ${characterNotes[m.shape]}</p>
    ${summary(b)}
    <div class="line">Двигатель <b>${m.cylinders} цил.</b></div>
    <div class="line">Коробка передач <b>${m.gears.length} ст. · AT</b></div>
    ${
      this.free ? '<button class="primary wide-btn" data-act="tab.style">Перейти к тюнингу</button>' : p.car === b.id
        ? `<h3>${icon('check')} Активная машина</h3>${wear.length ? `<p class="damage-summary">${wear.join(' · ')}</p>` : ''}<button class="ghost wide-btn" data-act="repair" ${repair(b) ? '' : 'disabled'}>Ремонт　${money(repair(b))}</button>`
        : `<button class="primary wide-btn" data-act="buy" ${switchBlocked || p.rep < m.rep || (!owned && p.credits < m.price) ? 'disabled' : ''}>${switchBlocked ? 'Смена машины недоступна' : owned ? 'Выбрать' : p.rep < m.rep ? 'Нужно ' + m.rep + ' RP' : 'Купить　' + money(m.price)}</button>${switchBlocked && wanted !== undefined ? '<p class="police-switch-note">Сначала завершите активную погоню на ' + models[wanted].name + '.</p>' : ''}${!switchBlocked && !owned && p.rep >= m.rep && p.credits < m.price ? `<p>Не хватает ${money(m.price - p.credits)}</p>` : ''}`
    }`
  }
  private featureChoices(b: Build, k: Feature) {
    const installed = this.c.build[k]
    const choices = options[k].slice(1, variants(b.id, k) + 1)
    return `<section class="garage-section"><div class="garage-section-heading"><h3>${options[k][0]}</h3><small>${choices.length} варианта</small></div>
      ${featureNotes[k] ? `<p class="garage-hint">${featureNotes[k]}</p>` : ''}
      <div class="garage-option-grid ${k === 'neon' ? 'neon-options' : ''}">
      ${choices
        .map((name, i) => {
          const active = b[k] === i,
            current = installed === i
          const glow = k === 'neon' ? neonPresets[i] : undefined
          const preview = glow
            ? `<i class="neon-option-sample ${i === 0 ? 'off' : ''}" style="--neon-a:${glow.color};--neon-b:${glow.secondary ?? glow.color}" aria-hidden="true"></i>`
            : ''
          return `<button class="garage-option ${active ? 'chosen' : ''}" data-act="pick.${k}:${i}" aria-pressed="${active}">${preview}<strong>${name}</strong><small>${current ? '✓ Установлено' : this.free ? (active ? 'В проекте' : 'Доступно') : active ? 'В проекте · ' + money(prices[k]) : money(prices[k])}</small></button>`
        })
        .join('')}</div></section>`
  }
  private studioBody(b: Build) {
    return `<section class="garage-section"><div class="garage-section-heading"><h3>Комплект кузова</h3><small>Быстрые сборки</small></div>
      <div class="garage-choices"><button data-act="kit.0">Заводской</button><button data-act="kit.1">Street</button><button data-act="kit.2">Circuit</button></div></section>
      <section class="garage-section"><div class="garage-section-heading"><h3>Ателье кузова</h3><small>Авторские детали</small></div><p class="garage-hint">Съёмные аэродетали. Не меняют физику.</p>
      <div class="garage-option-grid aero-options">${aeroKits
        .map((kit, i) => {
          const available = this.allowed(i),
            active = (b.aero ?? 0) === i,
            installed = (this.c.build.aero ?? 0) === i
          return `<button class="garage-option ${active ? 'chosen' : ''}" data-act="aero.${i}" ${available ? '' : 'disabled'} aria-pressed="${active}"><strong>${!available ? icon('lock') : ''}${kit.name}</strong><small>${!available ? 'Победите лидера района' : installed ? '✓ Установлено' : this.free ? 'Доступно' : kit.price ? money(kit.price) : 'Бесплатно'}</small><span>${kit.hint || 'Без дополнительных деталей'}</span></button>`
        })
        .join('')}</div></section>`
  }
  private studioLayers(b: Build) {
    const layers = b.layers ?? [],
      li = Math.min(this.layerIndex, layers.length - 1),
      l = layers[li]
    const row = (act: string, label: string, disabled = false, current = false) =>
      `<button data-act="${act}" ${disabled ? 'disabled' : ''} class="${current ? 'chosen' : ''}"${act.startsWith('layer.') ? ` aria-pressed="${current}"` : ''}>${label}</button>`
    const sample = (motif: number, color: string) =>
      `<svg viewBox="-1 -1 2 2" class="vinyl-sample" aria-hidden="true" fill="${color}">${(markShapes[motif] ?? []).map((polygon) => `<polygon points="${polygon.map(([x, y]) => `${x},${-y}`).join(' ')}"/>`).join('')}</svg>`
    return `<section class="garage-section vinyl-workshop"><div class="garage-section-heading"><h3>Редактор слоёв</h3><small>${layers.length} / ${MAX_VINYL_LAYERS}</small></div>
      <p class="garage-hint">${this.free ? 'Наклейки на обоих бортах. Добавляйте, перемещайте и изменяйте слои бесплатно.' : 'Наклейки на обоих бортах. Новый или изменённый слой — 180 CR. Перемещение в порядке наложения бесплатно.'}</p>
      <div class="vinyl-layers">${layers.map((v, i) => row('layer.' + i, sample(v.motif, v.color) + '<span><small>Слой ' + (i + 1) + '</small><strong>' + marks[v.motif] + '</strong></span>', false, li === i)).join('')}${row('addlayer', '<strong>+ Новый слой</strong>', layers.length >= MAX_VINYL_LAYERS)}</div>
      ${
        l
          ? `<div class="print-edit"><div class="garage-section-heading"><h3>Рисунок слоя ${li + 1}</h3><small>${marks[l.motif]}</small></div>
      <div class="motif-grid">${marks.map((name, i) => `<button data-act="layermotif.${i}" class="garage-option ${l.motif === i ? 'chosen' : ''}" aria-pressed="${l.motif === i}">${sample(i, l.color)}<strong>${name}</strong></button>`).join('')}</div>
      <div class="garage-section-heading"><h3>Цвет слоя</h3></div>
      <div class="swatches vinyl-colors">${coatings.map((value, i) => `<button data-act="layercolor.${i}" aria-label="Цвет слоя ${value}" aria-pressed="${l.color === value}" style="--paint:${value}" class="${l.color === value ? 'on' : ''}"></button>`).join('')}</div>
      <div class="garage-section-heading"><h3>Положение рисунка</h3></div>
      ${(
        [
          ['slide', 'Вдоль кузова', l.slide, -4, 4],
          ['rise', 'По высоте', l.rise, -2, 2],
          ['size', 'Масштаб', l.size, 0, 3],
          ['angle', 'Наклон', l.angle, -3, 3],
        ] as const
      )
        .map(
          ([key, label, val, min, max]) =>
            `<div class="ns-step"><span>${label}</span>${row('layeredit.' + key + '-', '−', val <= min)}<b>${key === 'size' ? Math.round((0.72 + 0.22 * val) * 100) + '%' : key === 'angle' ? val * 10 + '°' : val}</b>${row('layeredit.' + key + '+', '+', val >= max)}</div>`,
        )
        .join('')}
      <div class="studio-buttons">${row('layeredit.down', 'Ниже', li < 1)}${row('layeredit.up', 'Выше', li >= layers.length - 1)}${row('layeredit.delete', 'Удалить')}</div></div>`
          : '<p class="garage-hint">Добавьте первый слой, чтобы открыть редактор.</p>'
      }</section>`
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
      <div><input id="registration" type="text" data-plate maxlength="8" value="${b.plate}" placeholder="NS07" aria-describedby="plate-help" autocomplete="off" spellcheck="false" autocapitalize="characters"><button data-act="stockplate" title="Вернуть заводской номер">Сток</button></div>
      <small id="plate-help">Русские и латинские буквы, цифры</small></section>`
  }
  private paint(b: Build) {
    const colors = (['paint', 'accent'] as const)
      .map(
        (k, i) =>
          `<label class="paint-target ${k === this.paintTarget ? 'chosen' : ''}"><button data-act="color.${k}" aria-pressed="${k === this.paintTarget}"><strong>${i ? 'Акцент' : 'Кузов'}</strong><small>${b[k] === this.c.build[k] ? 'Установлено' : this.free ? 'В проекте' : money(prices[k])}</small></button><input aria-label="${i ? 'Цвет акцента' : 'Цвет кузова'}" type="color" value="${b[k]}" data-color="${k}"></label>`,
      )
      .join('')
    const swatches = palette
      .map(
        (v, i) =>
          `<button data-act="swatch.${i}" aria-label="${v}" aria-pressed="${b[this.paintTarget] === v}" style="--paint:${v}" class="${b[this.paintTarget] === v ? 'on' : ''}"></button>`,
      )
      .join('')
    return `<section class="garage-section"><div class="garage-section-heading"><h3>Палитра</h3><small>Любой оттенок</small></div><div class="paints">${colors}</div><div class="swatches">${swatches}</div></section>`
  }
  private style(b: Build) {
    const group = styleGroups.find(({ id }) => id === this.styleGroup) ?? styleGroups[0]
    const sections = styleSections[group.id]
    const section = sections?.find(({ id }) => id === this.styleSection) ?? sections?.[0]
    return `<div class="garage-style-title"><h3>${group.name}</h3><p>${group.hint}</p></div>
      ${sections ? `<nav class="garage-subnav" aria-label="Подразделы">${sections.map(({ id, label }) => `<button data-act="stylesection.${id}" class="${section?.id === id ? 'chosen' : ''}" aria-pressed="${section?.id === id}">${label}</button>`).join('')}</nav>` : ''}
      ${group.id === 'paint' ? this.paint(b) : section?.id === 'kits' ? this.studioBody(b) : group.id === 'designs' ? this.studioDesigns(b) : ''}
      ${(section?.keys ?? group.keys).map((k) => this.featureChoices(b, k)).join('')}
      ${section?.id === 'layers' ? this.studioLayers(b) : ''}`
  }
  private upgrades(b: Build) {
    const m = tune(b)
    const group = partGroups.find(({ id }) => id === this.partGroup) ?? partGroups[0]
    return `<div class="garage-style-title"><h3>${group.name}</h3><p>${group.hint}</p></div>${summary(b)}
    <p class="garage-hint">${this.free ? 'Свободно выбирайте любой из четырёх уровней: от стока до максимума.' : 'Покупка следующего уровня сразу устанавливает деталь. Всего три уровня.'}</p><div class="garage-parts">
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
        ${this.free ? `<div class="garage-option-grid free-levels" aria-label="Уровень ${parts[k]}">${[0,1,2,3].map(level => `<button class="garage-option ${b.mods[k] === level ? 'chosen' : ''}" data-act="freelevel.${k}:${level}" aria-pressed="${b.mods[k] === level}"><strong>${level === 0 ? 'Сток' : 'Уровень '+level}</strong></button>`).join('')}</div>` : `<button class="garage-part-buy" data-act="upgrade.${k}" ${!price || !affordable ? 'disabled' : ''}>${!price ? 'Установлен максимум' : !affordable ? 'Нужно ' + money(price) : 'Улучшить · ' + money(price)}</button>`}</article>`
      })
      .join('')}</div>
    ${
      group.id === 'drive'
        ? `<section class="garage-section"><div class="garage-section-heading"><h3>Передаточные числа</h3><small>Бесплатно</small></div>
    <button class="line" data-act="ratio">Главная пара <b>×${b.ratio.toFixed(2)}　›</b></button>
    <div class="gears">${m.gears.map((v, i) => `<div><label>${i + 1}</label><button data-act="down.${i}" aria-label="Удлинить передачу ${i + 1}">−</button><b>${v.toFixed(2)}</b><button data-act="up.${i}" aria-label="Укоротить передачу ${i + 1}">+</button></div>`).join('')}</div>
    <button data-act="factory" class="ghost wide-btn">Заводские передачи</button>
    <p class="fine">Большее передаточное число усиливает тягу на колёсах. Настройка бесплатна.</p></section>`
        : ''
    }`
  }
  bar() {
    const p = this.c.p
    if (this.free) {
      return `<div class="purchase"><div class="purchase-status"><div><small>${this.comparing ? 'Сравнение с сохранённой сборкой' : this.changed ? 'Есть несохранённые изменения' : 'Сборка сохранена'}</small><strong>Бесплатно</strong></div><span>Локальная сборка</span></div>
      <div class="purchase-actions"><button class="ghost" data-act="revert" ${this.changed ? '' : 'disabled'}>Сбросить</button><button class="compare" data-act="compare" aria-pressed="${this.comparing}" ${this.changed ? '' : 'disabled'}>${this.comparing ? 'К проекту' : 'Сравнить'}</button><button class="primary" data-act="apply" ${this.changed && !this.comparing ? '' : 'disabled'}>Сохранить</button></div></div>`
    }
    if (this.tab !== 'style') return ''
    const disabled =
      !this.changed || this.comparing || !this.allowed(this.draft.aero) || p.credits < this.price
    return `<div class="purchase"><div class="purchase-status"><div><small>${this.comparing ? 'Сравнение с установленным' : this.changed ? 'Стоимость проекта' : 'Все изменения сохранены'}</small><strong>${money(this.price)}</strong></div><span aria-live="polite">${p.credits < this.price ? 'Не хватает ' + money(this.price - p.credits) : 'Остаток ' + money(p.credits - this.price)}</span></div>
      <div class="purchase-actions"><button class="ghost" data-act="revert" ${this.changed ? '' : 'disabled'}>Сбросить</button><button class="compare" data-act="compare" aria-pressed="${this.comparing}" ${this.changed ? '' : 'disabled'}>${this.comparing ? 'К проекту' : 'Сравнить'}</button><button class="primary" data-act="apply" ${disabled ? 'disabled' : ''}>Установить</button></div></div>`
  }
  panel(returning = false) {
    const b = this.draft,
      m = tune(b),
      p = this.c.p
    const title = (key: string, text: string) =>
      `<button class="${this.tab === key ? 'chosen' : ''}" data-act="tab.${key}" aria-pressed="${this.tab === key}">${text}</button>`
    const photo = `<button class="garage-photo" data-act="photomode" title="Фоторежим" aria-label="Фоторежим">${icon('photo')}<span>Фоторежим</span></button>`
    const camera = `<div class="garage-camera"><button data-act="angle.rear">Сзади</button><button data-act="angle.side">Профиль</button><button data-act="angle.front">Спереди</button><button data-act="angle.cabin" title="Осмотреть панель. Потяните для поворота, колесо или щипок для приближения">Салон</button><button data-act="angle.seats" title="Осмотреть кресла. Потяните для поворота, колесо или щипок для приближения">Кресла</button><button data-act="light" title="Сменить площадку">${this.night ? 'Цех' : 'Ночь'}</button><button data-act="inspect">${icon('full')}${this.inspect ? 'Гараж' : 'Осмотр'}</button></div>`
    if (this.inspect)
      return camera + photo + `<button data-act="snapshot" class="wallet snap">Сохранить фото</button>`
    const controls =
      this.tab === 'shop' ? this.collection(b) : this.tab === 'style' ? this.style(b) : this.upgrades(b)
    return `<div class="shop garage-shell">
     <div class="shop-top">
      <div class="garage-head"><button class="icon" data-act="${returning ? 'street' : 'home'}">${icon('back')} ${returning ? 'На дорогу' : 'Меню'}</button><span>NIGHTSHIFT <i>${this.free ? 'СВОБОДНЫЙ ТЮНИНГ' : 'ГАРАЖ'}</i></span></div>
      <div class="shop-title"><h2>${m.name}</h2><em>${category[m.shape].toUpperCase()}　/　${m.drive}　/　${m.hp} Л. С.</em></div>
      <div class="tabs" aria-label="Разделы гаража">${title('shop', this.free ? 'Машины' : 'Автосалон')}${title('style', 'Внешность')}${title('parts', 'Техника')}</div>
      ${this.tab === 'style' ? `<nav class="garage-style-nav" aria-label="Категории внешности">${styleGroups.map((group, i) => `<button data-act="stylegroup.${group.id}" class="${this.styleGroup === group.id ? 'chosen' : ''}" aria-pressed="${this.styleGroup === group.id}"><small>0${i + 1}</small>${group.name}</button>`).join('')}</nav>` : ''}
      ${this.tab === 'parts' ? `<nav class="garage-style-nav" aria-label="Системы автомобиля">${partGroups.map((group, i) => `<button data-act="partgroup.${group.id}" class="${this.partGroup === group.id ? 'chosen' : ''}" aria-pressed="${this.partGroup === group.id}"><small>0${i + 1}</small>${group.name}</button>`).join('')}</nav>` : ''}
     </div>
     <div class="shop-body">${controls}</div>
     ${this.bar()}
    </div><div class="wallet">${this.free ? 'ВСЁ ДОСТУПНО　/　БЕСПЛАТНО' : money(p.credits) + '　/　' + p.rep + ' RP'}</div>${camera}${photo}`
  }
  act(act: string, arg: string) {
    const c = this.c,
      b = this.draft,
      p = c.p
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
        p.cars[p.cars.findIndex(d => d.id === b.id)] = structuredClone(b)
        this.draft = structuredClone(c.build)
        return true
      }
      if (act === 'revert') {
        this.draft = structuredClone(c.build)
        return true
      }
      if (act === 'freelevel') {
        const [raw, val] = arg.split(':')
        const k = raw as Upgrade, level = Number(val)
        if (this.tab !== 'parts' || !Object.hasOwn(parts, k) || !Number.isInteger(level) || level < 0 || level > 3) return false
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
      case 'layermotif':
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
        const layers = b.layers ?? []
        if (act === 'addlayer') {
          if (layers.length >= MAX_VINYL_LAYERS) return false
          this.layerIndex = layers.length
          b.layers = [...layers, newLayer(layers.length)]
          return true
        }
        if (act === 'layer') {
          if (!Number.isInteger(n) || !layers[n]) return false
          this.layerIndex = n
          return true
        }
        const li = Math.min(this.layerIndex, layers.length - 1),
          l = layers[li]
        if (!l) return false
        if (act === 'layermotif') {
          if (!Number.isInteger(n) || !marks[n]) return false
          l.motif = n
          return true
        }
        if (act === 'layercolor') {
          if (!Number.isInteger(n) || !coatings[n]) return false
          l.color = coatings[n]
          return true
        }
        if (arg === 'delete') {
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
          l[key] = Math.min(bounds[1], Math.max(bounds[0], l[key] + (d === '+' ? 1 : -1)))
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
        if (!['shop', 'style', 'parts'].includes(arg)) return false
        if (this.tab === arg) return true
        this.tab = arg
        this.layerIndex = 0
        if (this.free) return true
        break
      case 'inspect':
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
