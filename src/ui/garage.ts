import { type Build, models, parts, stock, tune, type Upgrade } from '../../shared/catalog'
import { type Career, cost, repair } from '../career'
import { icon, money, pad } from './icons'
const features = {
  wing: ['Спойлер', 'Нет', 'Sprint', 'Circuit'],
  hood: ['Капот', 'Базовый', 'Контраст', 'Жабры'],
  body: ['Обвес', 'Базовый', 'Расширенный'],
  rims: ['Диски', 'Vector', 'Gold', 'Graphite'],
  vinyl: ['Полосы', 'Нет', 'Контраст', 'Свет'],
  neon: ['Неон', 'Нет', 'Лёд', 'Роза', 'Лайм'],
  tint: ['Тонировка', 'Лёгкая', 'Средняя', 'Тёмная'],
  height: ['Клиренс', 'Сток', '−27 мм', '−54 мм'],
}
type Feature = keyof typeof features
const keys = Object.keys(features) as Feature[]
export class Garage {
  tab = 'shop'
  draft: Build
  constructor(public c: Career) {
    this.draft = structuredClone(c.build)
  }
  get price() {
    return [...keys, 'paint', 'accent'].reduce(
      (n, k) => n + (this.draft[k as keyof Build] !== this.c.build[k as keyof Build] ? 350 : 0),
      0,
    )
  }
  panel() {
    const b = this.draft,
      m = tune(b),
      p = this.c.p,
      owned = this.c.owned(b.id)
    const title = (key: string, text: string) =>
      `<button class="${this.tab === key ? 'chosen' : ''}" data-act="tab.${key}">${text}</button>`
    let controls = ''
    if (this.tab === 'shop') {
      controls = `<div class="switch"><button data-act="browse.-1">${icon('back')}</button><span>${pad(b.id + 1)} / ${pad(models.length)}</span><button data-act="browse.1">${icon('go')}</button></div>
 <div class="line">Мощность <b>${m.hp} л. с.</b></div><div class="line">Масса <b>${Math.round(m.kg)} кг</b></div><div class="line">Предел скорости <b>${Math.round(m.max)} км/ч</b></div>
 ${p.car === b.id ? `<h3>${icon('check')} Активная машина</h3><button class="ghost wide-btn" data-act="repair" ${repair(b) ? '' : 'disabled'}>Ремонт　${money(repair(b))}</button>` : `<button class="primary wide-btn" data-act="buy" ${p.rep < m.rep ? 'disabled' : ''}>${owned ? 'Выбрать' : p.rep < m.rep ? 'Нужно ' + m.rep + ' RP' : 'Купить　' + money(m.price)}</button>`}`
    } else if (this.tab === 'style') {
      controls = `<div class="paints">${(['paint', 'accent'] as const).map((k, i) => `<label>${i ? 'Акцент' : 'Кузов'}<input type="color" value="${b[k]}" data-color="${k}"></label>`).join('')}</div>
 ${keys.map((k) => `<button class="line" data-act="style.${k}">${features[k][0]}<b>${features[k][b[k] + 1]}　›</b></button>`).join('')}
 <button class="primary wide-btn" data-act="apply" ${!this.price ? 'disabled' : ''}>Установить　${money(this.price)}</button>`
    } else {
      controls = (Object.keys(parts) as Upgrade[])
        .map(
          (k) =>
            `<button class="line" data-act="upgrade.${k}" ${cost(b, k) ? '' : 'disabled'}>${parts[k]}　<small>${b.mods[k]}/3</small><b>${cost(b, k) ? money(cost(b, k)) : 'MAX'}</b></button>`,
        )
        .join('')
      controls += `<button class="line" data-act="ratio">Главная пара <b>×${b.ratio.toFixed(2)}　›</b></button>`
    }
    return `<div class="shop"><button class="icon" data-act="home">${icon('back')} Главное меню</button>
 <div class="shop-title"><h2>${m.name}</h2><em>${m.drive}　/　${m.hp} Л. С.</em></div>
 <div class="tabs">${title('shop', 'Автосалон')}${title('style', 'Стиль')}${title('parts', 'Тюнинг')}</div>${controls}</div>
 <div class="wallet">${money(p.credits)}　/　${p.rep} RP</div><div class="rotate">Тяните мышью для осмотра　·　Колесо для масштаба</div>`
  }
  act(act: string, arg: string) {
    const c = this.c,
      b = this.draft,
      p = c.p
    let ok = true
    switch (act) {
      case 'tab':
        this.tab = arg
        break
      case 'browse': {
        const id = (b.id + Number(arg) + models.length) % models.length
        this.draft = structuredClone(p.cars.find((a) => a.id === id) ?? stock(id))
        return true
      }
      case 'buy':
        ok = c.select(b.id)
        break
      case 'style': {
        const k = arg as Feature
        const limit = k === 'wing' && models[b.id].shape === 'suv' ? 2 : features[k].length - 1
        b[k] = (b[k] + 1) % limit
        return true
      }
      case 'upgrade':
        ok = c.improve(arg as Upgrade)
        break
      case 'apply':
        ok = c.pay(this.price, () => Object.assign(c.build, structuredClone(b)))
        break
      case 'repair':
        ok = c.fix()
        break
      case 'ratio':
        c.build.ratio = c.build.ratio >= 1.1 ? 0.9 : +(c.build.ratio + 0.05).toFixed(2)
        break
    }
    if (ok) this.draft = structuredClone(c.build)
    return ok
  }
}
