import { type Build, models, parts, stock, tune, type Upgrade } from '../../shared/catalog'
import { features, options, prices, variants, fitGear, type Feature } from '../../shared/customization'
import {
  aeroKits,
  applyDesign,
  coatings,
  compareParts,
  hasStyleChange,
  installCost,
  marks,
  newLayer,
  snapshot,
} from '../../shared/garageStudio'
import { hasCrewReward } from '../careerKings'
import { type Career, cost, repair } from '../career'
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
  hatch: 'На разгоне слышен высокий впуск. Короткая пауза при переключении помогает держать лёгкий хетчбэк в тяге.',
  fastback: 'Низкий пульсирующий V8 тянет с середины оборотов. На мокрой дороге задняя ось раньше уходит в скольжение.',
  sedan: 'В салоне мотор заметно приглушён. Быстрая семиступенчатая коробка и полный привод дают плавный разгон.',
  suv: 'Бас выхлопа слышен ещё на низких оборотах. Мягкая подвеска дольше раскачивается, коробка переключается без спешки.',
  gt: 'Мотор любит обороты, выпуск хорошо слышен под нагрузкой. Собранная подвеска и короткие переключения подходят быстрым дугам.',
  sport: 'Высокий тон впуска, жёсткая подвеска и самая короткая пауза при смене передачи. Шины заметно чувствительнее к воде.',
  yarix: 'Высокий голос небольшого мотора, тихий сброс газа. Узкие шины срываются в скольжение постепенно.',
  volf: 'Мягкий звук впуска, тяга доступна с середины оборотов. В повороте передняя ось первой начинает распрямлять траекторию.',
  verto: 'Двигатель приглушён из салона. Мягкая подвеска и длинная пауза коробки напоминают, что это семейный компактвэн.',
}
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
  draft: Build
  inspect = false
  night = true
  comparing = false
  layerIndex = 0
  designSlot = 0
  private allowed(aero = 0) {
    const kit = aeroKits[aero]
    return !!kit && (!kit.reward || hasCrewReward(this.c.p, kit.reward))
  }
  get preview() {
    return this.comparing ? structuredClone(this.c.build) : this.draft
  }
  paintTarget: 'paint' | 'accent' = 'paint'
  constructor(public c: Career) {
    this.draft = structuredClone(c.build)
  }
  get price() {
    return installCost(this.c.build, this.draft)
  }
  get changed() {
    return hasStyleChange(this.c.build, this.draft)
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
    <div class="garage-choices" aria-label="Городская серия">${models.map((car, id) => (['yarix', 'volf', 'verto'].includes(car.shape) ? `<button class="${id === b.id ? 'chosen' : ''}" data-act="model.${id}">${car.name}</button>` : '')).join('')}</div>
    ${policeCompact(p, b.id, true)}
    <p class="fine factory-note"><b>В заводском исполнении.</b> ${characterNotes[m.shape]}</p>
    ${summary(b)}
    <div class="line">Двигатель <b>${m.cylinders} цил.</b></div>
    <div class="line">Коробка передач <b>${m.gears.length} ст. · AT</b></div>
    ${
      p.car === b.id
        ? `<h3>${icon('check')} Активная машина</h3>${wear.length ? `<p class="damage-summary">${wear.join(' · ')}</p>` : ''}<button class="ghost wide-btn" data-act="repair" ${repair(b) ? '' : 'disabled'}>Ремонт　${money(repair(b))}</button>`
        : `<button class="primary wide-btn" data-act="buy" ${switchBlocked || p.rep < m.rep || (!owned && p.credits < m.price) ? 'disabled' : ''}>${switchBlocked ? 'Смена машины недоступна' : owned ? 'Выбрать' : p.rep < m.rep ? 'Нужно ' + m.rep + ' RP' : 'Купить　' + money(m.price)}</button>${switchBlocked && wanted !== undefined ? '<p class="police-switch-note">Сначала завершите активную погоню на ' + models[wanted].name + '.</p>' : ''}${!switchBlocked && !owned && p.rep >= m.rep && p.credits < m.price ? `<p>Не хватает ${money(m.price - p.credits)}</p>` : ''}`
    }`
  }
  private studio(b: Build) {
    const slot = this.designSlot,
      designs = this.c.p.designs?.[b.id],
      layers = b.layers ?? [],
      li = Math.min(this.layerIndex, layers.length - 1)
    const l = layers[li],
      row = (act: string, label: string, disabled = false, current = false) =>
        `<button data-act="${act}" ${disabled ? 'disabled' : ''} class="${current ? 'chosen' : ''}">${label}</button>`
    return `<section class="ns-studio"><h3>Ателье кузова</h3><p>Съёмные аэродетали · не меняют физику.</p>
      <div class="ns-kit-list">${aeroKits
        .map((k, i) => {
          const available = this.allowed(i),
            applied = (b.aero ?? 0) === i
          return `<button class="${applied ? 'chosen' : ''}" data-act="aero.${i}" ${available ? '' : 'disabled'} aria-pressed="${applied}"><strong>${k.name}</strong> · ${k.price ? k.price + ' CR' : 'снять'}<small>${available ? k.hint || 'Без дополнительной геометрии' : 'Закрыт: победите лидера района · ' + k.hint}</small></button>`
        })
        .join('')}</div>
      <h3>Слои винила <small>${layers.length} / 3</small></h3><p>Оба борта · печать нового или изменённого слоя 180 CR. Верхний в списке наносится первым.</p>
      <div class="studio-buttons">${layers.map((v, i) => row('layer.' + i, '#' + (i + 1) + ' ' + marks[v.motif], false, li === i)).join('')}${row('addlayer', '+ Слой', layers.length >= 3)}</div>
      ${
        l
          ? `<div class="print-edit"><div class="studio-buttons">${row('layeredit.motif', 'Рисунок: ' + marks[l.motif])}${row('layeredit.color', '<i style="background:' + l.color + '"></i>Цвет')}</div>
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
       <div class="studio-buttons">${row('layeredit.down', 'Ниже слоя', li < 1)}${row('layeredit.up', 'Выше слоя', li >= layers.length - 1)}${row('layeredit.delete', 'Убрать')}</div></div>`
          : ''
      }
      <h3>Проекты внешности</h3><p>Три проекта на эту машину. Запись и примерка бесплатны; установка оплачивает только различия с текущим видом.</p>
      <div class="studio-buttons">${[0, 1, 2].map((i) => row('designslot.' + i, i + 1 + (designs?.[i] ? ' · записан' : ' · пуст'), false, i === slot)).join('')}</div>
      <div class="studio-buttons">${row('savedesign', designs?.[slot] ? 'Перезаписать ' + (slot + 1) : 'Записать ' + (slot + 1))}${row('loaddesign', 'Примерить ' + (slot + 1), !designs?.[slot])}</div></section>`
  }
  private style(b: Build) {
    const colors = (['paint', 'accent'] as const)
      .map(
        (k, i) =>
          `<label><button data-act="color.${k}" class="${k === this.paintTarget ? 'chosen' : ''}">${i ? 'Акцент' : 'Кузов'}</button><input aria-label="${i ? 'Цвет акцента' : 'Цвет кузова'}" type="color" value="${b[k]}" data-color="${k}"></label>`,
      )
      .join('')
    const swatches = palette
      .map(
        (v, i) =>
          `<button data-act="swatch.${i}" aria-label="${v}" style="--paint:${v}" class="${b[this.paintTarget] === v ? 'on' : ''}"></button>`,
      )
      .join('')
    return `<div class="garage-choices" aria-label="Обвес"><button data-act="kit.0">Заводской</button><button data-act="kit.1">Street</button><button data-act="kit.2">Circuit</button></div>
    ${this.studio(b)}
    <div class="plate-edit">
     <label for="registration">Номерной знак <small><span id="plate-count">${b.plate.length}</span> / 8 · бесплатно</small></label>
     <div><input id="registration" type="text" data-plate maxlength="8" value="${b.plate}" placeholder="NS07" aria-describedby="plate-help" autocomplete="off" spellcheck="false" autocapitalize="characters"><button data-act="stockplate" title="Вернуть заводской номер">Сток</button></div>
     <small id="plate-help">Русские и латинские буквы, цифры</small>
    </div>
    <div class="paints">${colors}</div><div class="swatches">${swatches}</div>
     ${features.map((k) => `<button class="line ${b[k] !== this.c.build[k] ? 'modified' : ''}" data-act="style.${k}" title="Изменение за ${prices[k]} CR">${options[k][0]}<b>${options[k][b[k] + 1]}　›</b></button>`).join('')}
     <p class="fine">${['Sport для смешанных условий.', 'Низкий профиль лучше держит сухую дорогу. В дождь сцепление снижается сильнее.', 'Touring лучше держит мокрую дорогу, немного уступая на сухой.'][b.compound]}</p>
    `
  }
  private upgrades(b: Build) {
    const m = tune(b)
    return (
      summary(b) +
      (Object.keys(parts) as Upgrade[])
        .map((k) => {
          const price = cost(b, k)
          const delta = price
            ? compareParts(b, k)
                .map(
                  (row) =>
                    `<small class="stat-delta">${row.name}: ${row.before} → <strong>${row.after}</strong> ${row.unit}</small>`,
                )
                .join('')
            : ''
          return `<button class="line mod" data-act="upgrade.${k}" ${price ? '' : 'disabled'}><span>${parts[k]}<small>${benefits[k]}</small>${delta}</span><span class="tiers" aria-label="${b.mods[k]} из 3">${[0, 1, 2].map((i) => `<i class="${i < b.mods[k] ? 'on' : ''}"></i>`).join('')}</span><b>${price ? money(price) : 'MAX'}</b></button>`
        })
        .join('') +
      `<button class="line" data-act="ratio">Главная пара <b>×${b.ratio.toFixed(2)}　›</b></button>
    <div class="gears">${m.gears.map((v, i) => `<div><label>${i + 1}</label><button data-act="down.${i}" aria-label="Удлинить передачу ${i + 1}">−</button><b>${v.toFixed(2)}</b><button data-act="up.${i}" aria-label="Укоротить передачу ${i + 1}">+</button></div>`).join('')}</div>
    <button data-act="factory" class="ghost wide-btn">Заводские передачи</button>
    <p class="fine">Большее передаточное число усиливает тягу на колёсах. Настройка бесплатна. Покупка уровня ставит деталь сразу.</p>`
    )
  }
  bar() {
    const p = this.c.p
    return `     ${this.tab === 'style' && this.changed ? `<button class="compare" data-act="compare" aria-pressed="${this.comparing}">${this.comparing ? 'Установленные детали · Вернуться к проекту' : 'Сравнить с установленными деталями'}</button>` : ''}
     ${this.tab === 'style' ? `<div class="purchase"><button class="ghost" data-act="revert" ${this.changed ? '' : 'disabled'}>Сбросить</button><button class="primary" data-act="apply" ${!this.changed || this.comparing || !this.allowed(this.draft.aero) || p.credits < this.price ? 'disabled' : ''}>${p.credits < this.price ? 'Нужно' : 'Установить'}　${money(this.price)}</button></div>` : ''}`
  }
  panel(returning = false) {
    const b = this.draft,
      m = tune(b),
      p = this.c.p
    const title = (key: string, text: string) =>
      `<button class="${this.tab === key ? 'chosen' : ''}" data-act="tab.${key}">${text}</button>`
    const photo = `<button class="garage-photo" data-act="photomode" title="Фоторежим" aria-label="Фоторежим">${icon('photo')}<span>Фоторежим</span></button>`
    const camera = `<div class="garage-camera"><button data-act="angle.rear">Сзади</button><button data-act="angle.side">Профиль</button><button data-act="angle.front">Спереди</button><button data-act="angle.cabin" title="Осмотреть панель. Потяните для поворота, колесо или щипок для приближения">Салон</button><button data-act="angle.seats" title="Осмотреть кресла. Потяните для поворота, колесо или щипок для приближения">Кресла</button><button data-act="light" title="Сменить площадку">${this.night ? 'Цех' : 'Ночь'}</button><button data-act="inspect">${icon('full')}${this.inspect ? 'Гараж' : 'Осмотр'}</button></div>`
    if (this.inspect)
      return camera + photo + `<button data-act="snapshot" class="wallet snap">Сохранить фото</button>`
    const controls =
      this.tab === 'shop' ? this.collection(b) : this.tab === 'style' ? this.style(b) : this.upgrades(b)
    return `<div class="shop">
     <div class="shop-top">
      <button class="icon" data-act="${returning ? 'street' : 'home'}">${icon('back')} ${returning ? 'На дорогу' : 'Главное меню'}</button>
      <div class="shop-title"><h2>${m.name}</h2><em>${category[m.shape].toUpperCase()}　/　${m.drive}　/　${m.hp} Л. С.</em></div>
      <div class="tabs">${title('shop', 'Автосалон')}${title('style', 'Стиль')}${title('parts', 'Тюнинг')}</div>
     </div>
     <div class="shop-body">${controls}</div>
     ${this.bar()}
    </div><div class="wallet">${money(p.credits)}　/　${p.rep} RP</div>${camera}${photo}`
  }
  act(act: string, arg: string) {
    const c = this.c,
      b = this.draft,
      p = c.p
    let ok = true
    if (act === 'compare' && this.tab === 'style' && this.changed) {
      this.comparing = !this.comparing
      return true
    }
    if (act === 'light') {
      this.night = !this.night
      return true
    }
    if (this.comparing && act === 'apply') return false
    if (act !== 'inspect') this.comparing = false
    switch (act) {
      case 'designslot':
      case 'savedesign':
      case 'loaddesign':
      case 'aero':
      case 'layer':
      case 'addlayer':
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
          rows[this.designSlot] = snapshot(b)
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
          if (layers.length >= 3) return false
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
      case 'tab':
        this.tab = arg
        break
      case 'inspect':
        this.inspect = !this.inspect
        return true
      case 'model':
      case 'browse': {
        const id = act === 'model' ? Number(arg) : (b.id + Number(arg) + models.length) % models.length
        if (this.tab !== 'shop' || !Number.isInteger(id) || !models[id]) return false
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
        b[this.paintTarget] = palette[+arg]
        return true
      case 'style': {
        const k = arg as Feature
        b[k] = (b[k] + 1) % variants(b.id, k)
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
