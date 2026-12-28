import { models } from '../../shared/catalog'
import { events } from '../../shared/race'
import { money, pad, icon } from './icons'
import { levels } from '../profiles/start'
import { slots, type Slot, type Vault, type SaveProblem } from '../profiles/vault'
import { exportSave, parseSave, safeName, saveLimit, type Profile } from '../profiles/codec'
import './profiles.css'

const faults: Record<SaveProblem, string> = {
  storage: 'Сохранение недоступно. Экспортируйте карьеру в файл перед закрытием игры.',
  unreadable: 'Запись повреждена. Импортируйте файл в другой слот или создайте новую карьеру.',
  conflict:
    'Эта карьера изменена в другой вкладке. Ваши изменения остались в памяти. Сохраните их в файл или в другой слот.',
}
export const warning = (v: Vault) =>
  v.problem
    ? faults[v.problem]
    : v.recovered
      ? 'Загружена резервная копия. Проверьте прогресс и сохраните его.'
      : ''
function saveFile(p: Profile) {
  const blob = new Blob([exportSave(p)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'NIGHTSHIFT-' + p.name + '-' + new Date().toISOString().slice(0, 10) + '.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1500)
}
const button = (act: string, label: string, accent = false) =>
  `<button class="${accent ? 'primary' : 'ghost'}" data-act="profile.${act}">${label}</button>`
const row = (p: Profile) => `<div class="profile-car">${icon('car')} ${models[p.car].name}</div>
<div class="line">Победы<b>${pad(p.wins.length)} / ${events.length}</b></div><div class="line">Репутация<b>${p.rep} RP</b></div>
<div class="line">Соперники<b>${p.difficulty === undefined ? 'По настройкам' : levels[p.difficulty]}</b></div><div class="line">Баланс<b>${money(p.credits)}</b></div><div class="line">В гараже<b>${pad(p.cars.length)}</b></div>`

interface Review {
  slot: Slot
  revision: string | null
  p: Profile
  label: string
  reload?: boolean
}
export class ProfileScreen {
  private review?: Review
  private epoch = 0
  constructor(
    private vault: Vault,
    private display: (html: string) => void,
    private home: () => void,
    private notify: (s: string) => void,
    private create: (slot: Slot, guest?: Profile) => void,
  ) {}
  private draw() {
    const v = this.vault
    const r = this.review
    const heading = `<div class="title"><h2>Профили</h2><span>ЛИОРА　/　<em>${pad(v.slot + 1)}</em></span></div>`
    if (r) {
      const occupied = r.revision !== null
      this.display(
        heading +
          `<section class="panel profile-review">
       <h3>${pad(r.slot + 1)}　/　${r.label}</h3>
       <label class="namebox">Позывной<input maxlength="18" id="driver" value="${r.p.name}" autocomplete="off" ${r.reload ? 'readonly' : ''}></label>
       ${row(r.p)}
       <p>${r.reload ? 'Изменения этой вкладки будут сброшены.' : occupied ? 'Текущая карьера в слоте будет заменена. Её последнюю исправную версию можно восстановить из резерва.' : 'Игра будет сохраняться в этом слоте.'}</p>
       <div class="actions">${button('cancel', 'Назад')}${button('confirm', r.reload ? 'Загрузить' : occupied ? 'Заменить' : 'Сохранить', true)}</div>
      </section>`,
      )
      document.querySelector<HTMLInputElement>('#driver')?.select()
      return
    }
    const warningText = warning(v)
    const entries = slots
      .map((slot) => {
        const item = v.entry(slot)
        const source = item.primary ?? item.backup
        const p = item.active && (source || v.dirty) ? v.profile : source
        const keyed = (k: string, n: string, primary = false) => button(k + '-' + slot, n, primary)
        const date =
          Number.isFinite(item.updated) && item.updated > 0
            ? new Date(item.updated).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })
            : ''
        return `<section class="profile-card ${item.active ? 'selected' : ''}">
      <h3>${pad(slot + 1)}　/　${p?.careerPending ? 'Свободная езда' : (item.active && p) ? 'За рулём' : source ? 'Карьера' : item.damaged ? 'Ошибка' : 'Свободно'}</h3>
      <h2>${p?.name ?? 'Новый пилот'}</h2>
      <small>${date || 'Локальная запись'}</small>
      ${p ? row(p) : `<div class="empty-save">${icon('pilot')}<p>Начните собственную карьеру или загрузите файл с другого устройства.</p></div>`}
      <div class="profile-actions">
       ${
         item.active && p
           ? (v.problem === 'conflict' || v.outdated) && source
             ? keyed('reload', 'Загрузить с диска', true)
             : v.recovered
               ? keyed('recover', 'Сохранить копию', true)
               : keyed('rename', 'Позывной')
           : source
             ? keyed('open', 'Играть', true)
             : ''
       }
       ${p ? keyed('export', 'В файл') : ''}
       ${!item.active && v.problem === 'conflict' ? keyed('copy', 'Копия из памяти') : ''}
       ${item.backup ? keyed('backup', 'Из резерва') : ''}
       ${keyed('new', p?.careerPending ? 'Оформить карьеру' : source ? 'Начать заново' : 'Создать', !source || !!p?.careerPending)}
       ${keyed('import', 'Из файла')}
      </div></section>`
      })
      .join('')
    this.display(
      heading +
        `${warningText ? '<p class="save-alert">' + warningText + '</p>' : ''}<div class="profile-list">${entries}</div>
     <p>Одно сохранение на слот. Для переноса на другое устройство сохраните файл JSON. Восстановление возвращает прогресс до предыдущей записи. Уровень соперников сохраняется в профиле. Настройки физики и очки SP общие для этого браузера.</p>`,
    )
  }
  show() {
    this.review = undefined
    this.epoch++
    this.draw()
  }
  close() {
    this.epoch++
  }
  back() {
    if (this.review) this.show()
    else this.home()
  }
  act(action: string) {
    const [k, index] = action.split('-')
    const v = this.vault
    if (k === 'cancel') return this.show()
    if (k === 'confirm') {
      const r = this.review
      if (!r) return
      const name = safeName(document.querySelector<HTMLInputElement>('#driver')!.value)
      if (!name) return this.notify('Укажите позывной буквами или цифрами')
      r.p.name = name
      if (!r.reload) r.p.nameChosen = true
      if (r.reload ? v.select(r.slot) : v.replace(r.slot, r.p, r.revision)) return this.home()
      this.show()
      return this.notify(warning(v) || 'Сохранить не удалось')
    }
    const slot = slots[Number(index)]
    if (slot === undefined) return
    const entry = v.entry(slot)
    const source = entry.primary ?? entry.backup
    const current = entry.active ? v.profile : source
    const review = (p: Profile, label: string, reload = false) => {
      this.review = { p: structuredClone(p), slot, revision: v.revision(slot), label, reload }
      this.draw()
    }
    if (k === 'open') {
      if (v.dirty && !v.flush()) return this.notify('Сначала экспортируйте текущий профиль')
      if (v.select(slot)) return this.home()
      return this.notify(warning(v) || 'Профиль не найден')
    }
    if (k === 'reload' && source) return review(source, 'Версия на диске', true)
    if (k === 'export' && current) return saveFile(current)
    if (k === 'new') return this.create(slot, current?.careerPending && (!entry.damaged || source) ? current : undefined)
    if (k === 'backup' && entry.backup) return review(entry.backup, 'Резервная копия')
    if (k === 'copy') return review(v.profile, 'Дублировать текущую карьеру')
    if (k === 'recover' || k === 'rename') {
      if (v.outdated || v.problem) return this.notify(warning(v) || 'Обновите вкладку')
      return review(v.profile, k === 'recover' ? 'Восстановление' : 'Изменить позывной')
    }
    if (k === 'import') {
      const ticket = ++this.epoch
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = '.json,application/json'
      input.onchange = async () => {
        const file = input.files?.[0]
        if (!file) return
        if (file.size > saveLimit) return this.notify(`Размер файла превышает ${saveLimit / 1000} КБ`)
        try {
          const data = parseSave(await file.text())
          if (this.epoch !== ticket) return
          if (!data) return this.notify('Не удалось распознать сохранение NIGHTSHIFT')
          review(data, 'Импорт файла')
        } catch {
          this.notify('Файл недоступен')
        }
      }
      input.click()
    }
  }
}
