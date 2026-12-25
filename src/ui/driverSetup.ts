import { models } from '../../shared/catalog'
import { isDifficulty, type Profile } from '../profiles/codec'
import { hasGuestGarage, levels, registerDriver, starterFunds, startChoices } from '../profiles/start'
import { starterMetrics } from '../profiles/starterSpecs'
import { type Slot, type Vault } from '../profiles/vault'
import { icon, money, pad } from './icons'
import { warning } from './profiles'
import './driverSetup.css'

const descriptions: Record<number, [string, string]> = {
  7: ['Лёгкий хетчбэк', 'Всего 880 кг. Скромный мотор оценит чистый выход из поворота.'],
  8: ['Высокий хетчбэк', 'Цепкие шины и спокойный передний привод для первых вечерних заездов.'],
  9: ['Семейный компактвэн', 'Самый мощный из трёх. Выигрывает в темпе на длинной прямой.'],
}
function modelImage(id: number) {
  const shape = models[id].shape
  return ['yarix', 'volf', 'verto'].includes(shape)
    ? import.meta.env.BASE_URL + 'starters/' + shape + '.webp'
    : ''
}
function spec(id: number, choices: readonly number[]) {
  const m = models[id],
    image = modelImage(id),
    info = descriptions[id]
  const metrics = starterMetrics(id, choices)
  return `<div class="setup-stage" style="--model-paint:${m.paint}">
    <div class="stage-badge">ЛИОРА <i></i> ГАРАЖ</div>
    ${image ? `<img class="starter-hero-img" src="${image}" alt="${m.name} — игровая модель в заводском исполнении" decoding="async">` : '<span class="garage-owned">Автомобиль из твоего гаража</span>'}
    <div class="stage-id">${pad(choices.indexOf(id) + 1)} <small>/ ${pad(choices.length)}</small></div>
  </div><div class="setup-spec"><div class="setup-series">${info?.[0] ?? 'Свой гараж'}</div><h3>${m.name}</h3>
    <p class="setup-blurb">${info?.[1] ?? 'Сохранённая машина и все её детали останутся в гараже.'}</p>
    <div class="setup-facts"><b>${m.hp}<small>л. с.</small></b><b>${m.kg.toLocaleString('ru-RU')}<small>кг</small></b><b>${m.drive}</b></div>
    <div class="setup-metrics">${metrics.map((v) => `<div class="car-meter" role="meter" aria-label="${v.label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v.pct}" aria-valuetext="${v.value}"><div><span>${v.label}</span><b>${v.value}</b></div><i><em style="--score:${v.pct}%"></em></i></div>`).join('')}</div>
  </div>`
}
export class DriverSetup {
  private guest?: Profile
  private slot: Slot = 0
  private revision: string | null = null
  private choice = 0
  private cancel = () => {}
  private done = () => {}
  constructor(
    private vault: Vault,
    private ui: HTMLElement,
    private screen: (html: string, overlay?: boolean) => void,
  ) {}
  open(slot: Slot, guest: Profile | undefined, level: number, cancel: () => void, done: () => void) {
    const v = this.vault,
      entry = v.entry(slot)
    this.revision = v.revision(slot)
    this.slot = slot
    this.guest = guest
    this.cancel = cancel
    this.done = done
    const owned = !!guest && hasGuestGarage(guest)
    const choices = startChoices(guest)
    this.choice = guest && choices.includes(guest.car) ? guest.car : choices[0]
    const buttons = choices
      .map((id, i) => {
        const m = models[id],
          selected = this.choice === id
        const preview = modelImage(id)
        return `<button type="button" id="starter-${id}" data-act="setup.car-${id}" data-starter-car="${id}" aria-pressed="${selected}" data-pad-up="driver-level" data-pad-left="starter-${choices[Math.max(0, i - 1)]}" data-pad-right="starter-${choices[Math.min(choices.length - 1, i + 1)]}" data-pad-down="register-driver" style="--paint:${m.paint}">${preview ? `<img src="${preview}" alt="" decoding="async">` : ''}<span class="starter-card-label"><small>${pad(i + 1)} / ${m.drive}</small><b>${m.name}</b></span></button>`
      })
      .join('')
    const replace = !guest && !!(entry.primary || entry.backup || entry.damaged)
    this.screen(
      `<main class="driver-setup" aria-labelledby="setup-heading"><nav><button class="icon" data-act="setup.cancel">${icon('back')} Назад</button><span>ЛИОРА　/　СЛОТ ${pad(slot + 1)}</span></nav>
      <div class="setup-head"><div class="setup-title"><div class="eyebrow">Карьера　/　Регистрация пилота</div><h2 id="setup-heading">Первый выезд</h2></div>
      <div class="setup-pilot"><label for="driver">Позывной<input id="driver" type="text" value="${guest?.name ?? 'Пилот'}" autocomplete="off" spellcheck="false" maxlength="18" data-pad-down="driver-level"></label>
      <label for="driver-level">Уровень соперников<select id="driver-level" data-pad-up="driver" data-pad-down="starter-${this.choice}">${levels.map((l, i) => `<option value="${i}" ${i === level ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div></div>
      <section class="setup-garage" aria-label="${owned ? 'Твой гараж' : 'Стартовая машина'}">
        <div id="selected-model" class="setup-showcase" aria-live="polite">${spec(this.choice, choices)}</div>
        <div class="setup-choices-label"><h3>${owned ? 'Твой гараж' : 'Выбери машину'}</h3><small>${owned ? 'Заработанное сохранится' : 'Одна машина в подарок'}</small></div>
        <div class="starter-list">${buttons}</div>
        <details class="setup-method"><summary>Как сравниваются машины</summary><p>Заводская комплектация. Разгон и тормозной путь замерены игровым движком на сухой дороге в режиме Balanced, без нитро. Скорость — среднее за 110–120-ю секунды полного газа на ровной прямой; это не расчётный предел коробки. Управляемость — коэффициент сцепления шин. Полная шкала — лучший показатель среди машин в этом списке.</p></details>
      </section>
      ${replace ? `<p class="save-alert">Карьера в слоте ${pad(slot + 1)} будет заменена после подтверждения. Другие слоты не изменятся.</p>` : ''}
      <div class="setup-bottom"><span>Баланс на старте　<b>${money(guest?.credits ?? starterFunds)}</b></span><button type="button" id="register-driver" data-pad-up="starter-${this.choice}" class="primary" data-act="setup.confirm">${replace ? 'Заменить и начать' : 'Начать карьеру'} ${icon('go')}</button></div>
      <p class="setup-error" role="alert"></p></main>`,
      true,
    )
    // Don't summon a mobile text keyboard just by opening the menu.
    this.ui.querySelector<HTMLElement>('#driver-level')?.focus({ preventScroll: true })
  }
  act(k: string) {
    if (k === 'cancel') return this.cancel()
    const choices = startChoices(this.guest)
    if (k.startsWith('car-')) {
      const id = Number(k.slice(4))
      if (!choices.includes(id)) return
      this.choice = id
      this.ui.querySelector<HTMLElement>('#selected-model')!.innerHTML = spec(id, choices)
      this.ui
        .querySelectorAll<HTMLElement>('[data-starter-car]')
        .forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.starterCar) === id)))
      this.ui.querySelector<HTMLElement>('#driver-level')!.dataset.padDown = 'starter-' + id
      this.ui.querySelector<HTMLElement>('#register-driver')!.dataset.padUp = 'starter-' + id
      return
    }
    if (k !== 'confirm') return
    const input = this.ui.querySelector<HTMLInputElement>('#driver')!
    const difficulty = Number(this.ui.querySelector<HTMLSelectElement>('#driver-level')!.value)
    const next = isDifficulty(difficulty) && registerDriver(input.value, difficulty, this.choice, this.guest)
    const error = this.ui.querySelector<HTMLElement>('.setup-error')!
    if (!next) {
      error.textContent = 'Укажи позывной: от 1 до 18 букв или цифр.'
      input.focus()
      return
    }
    if (!this.vault.replace(this.slot, next, this.revision)) {
      error.textContent = warning(this.vault) || 'Не удалось сохранить профиль. Вернись к списку слотов.'
      return
    }
    this.done()
  }
}
