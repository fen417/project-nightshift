import './options.css'
import { settings, names, type Key } from '../settings'
import { keyText } from '../input'
import { graphicsPanel } from './graphicsOptions'
import { mountPreview } from './graphicsPreview'
import { select, slider, toggle } from './optionRows'
import { icon } from './icons'

const tabs = [
  ['graphics', 'Графика', 'display'],
  ['sound', 'Звук', 'sound'],
  ['controls', 'Управление', 'wheel'],
  ['camera', 'Камера', 'photo'],
  ['keys', 'Клавиши', 'keyboard'],
  ['interface', 'Интерфейс', 'hud'],
] as const

function sound() {
  return `<div><h3>Громкость</h3>
    ${slider('music', 'Музыка', 0, 1, 0.05, 'volume')}
    ${slider('engine', 'Машины', 0, 1, 0.05, 'volume')}
    ${slider('world', 'Окружение', 0, 1, 0.05, 'volume')}
    ${slider('police', 'Рация полиции', 0, 1, 0.05, 'volume')}
    ${slider('ui', 'Интерфейс', 0, 1, 0.05, 'volume')}
  </div><div><h3>Музыка в поездке</h3>
    ${toggle('shuffleTracks', 'Перемешивать треки без повторов', settings.shuffleTracks)}
    ${toggle('districtMusic', 'Темы районов вместо треков', settings.districtMusic)}
    <p>Чтобы пропустить трек во время поездки, нажмите <kbd data-binding="track">${keyText('track')}</kbd>.</p>
    <h3>Рация полиции</h3>
    ${toggle('radioText', 'Субтитры рации', settings.radioText)}
    <p>Голоса рации · elevenlabs.io</p></div>`
}

function controls() {
  return `<div><h3>Вождение</h3>
    ${select('mode', 'Физика', ['Arcade', 'Balanced', 'Simulation'], settings.mode)}
    ${select('difficulty', 'Соперники', ['Новичок', 'Обычный', 'Эксперт'], settings.difficulty)}
    <h3>Руль</h3>
    ${slider('sensitivity', 'Чувствительность', 0.3, 1.4)}
    ${slider('dead', 'Мёртвая зона стика', 0, 0.4, 0.01)}
    <p>Если машину уводит в сторону, когда вы отпускаете стик, увеличьте мёртвую зону.</p>
  </div><div><h3>Режимы вождения</h3>
    <p><b>Arcade</b> помогает входить в повороты. <b>Simulation</b> оставляет больше контроля над сцеплением водителю. <b>Balanced</b> сочетает оба подхода.</p>
    <p>В одиночной поездке режим можно сменить в паузе. В сетевой гонке у всех Balanced.</p>
    <h3>Приёмы на трассе</h3>
    <p><b>Нитро</b> работает от 30 км/ч. Удерживайте газ и нитро. Через 3 с после отпускания запас начнёт восстанавливаться при скорости от 30 км/ч. В драге нитро отключено.</p>
    <p><b>Воздушный поток</b> помогает разгоняться и держать курс. От 44 км/ч держитесь в нескольких метрах за попутной машиной и удерживайте газ. По краям экрана появятся светлые полосы.</p></div>`
}

function camera() {
  return `<div><h3>Погоня</h3>
    ${slider('fov', 'Угол обзора', 48, 85, 1, '°')}
    ${slider('offset', 'Дистанция', -1, 2, 0.1)}
    ${slider('chaseHeight', 'Высота камеры', -0.45, 0.8, 0.05)}
    ${slider('follow', 'Скорость слежения', 5, 16, 0.2)}
    <h3>Салон</h3>
    ${slider('cabinFov', 'Угол обзора', 55, 88, 1, '°')}
    ${slider('seatDepth', 'Положение сиденья', -0.075, 0.1, 0.005)}
    ${slider('seatHeight', 'Высота глаз', -0.045, 0.05, 0.005)}
  </div><div><h3>Капот</h3>
    ${slider('hoodFov', 'Угол обзора', 48, 88, 1, '°')}
    ${slider('hoodHeight', 'Высота камеры', -0.07, 0.16, 0.01)}
    <h3>Бампер</h3>
    ${slider('bumperFov', 'Угол обзора', 48, 90, 1, '°')}
    ${slider('bumperHeight', 'Высота камеры', -0.16, 0.34, 0.01)}
    <p>Сменить ракурс в поездке <kbd data-binding="camera">${keyText('camera')}</kbd></p></div>`
}

function keys() {
  const commands = (Object.keys(names) as Key[]).map(
    (k) =>
      `<button class="option-row" data-act="bind.${k}">${names[k]} <kbd data-binding="${k}">${keyText(k)}</kbd></button>`,
  )
  return `<div><h3>Клавиатура</h3>
    <p>Выберите действие и нажмите новую клавишу. Если она занята, команды поменяются клавишами.</p>
    ${commands.join('')}</div>
    <div><h3>Геймпад</h3>
    ${[
      ['Руль', 'LS'],
      ['Газ / тормоз', 'RT / LT'],
      ['Ручник', 'A'],
      ['Нитро', 'LB'],
      ['Оглянуться', 'X'],
      ['Камера', 'Y'],
      ['Вернуться на трассу', 'B'],
      ['Действие в городе', 'RB'],
      ['Сообщения Мики', 'Крестовина ↑'],
      ['Карта', 'View'],
      ['Пауза', 'Start'],
    ]
      .map(([name, key]) => `<div class="option-row">${name}<kbd>${key}</kbd></div>`)
      .join('')}
    <p>В драге меняйте полосу левым стиком, повышайте передачу кнопкой RB и понижайте кнопкой LB.</p>
    <p>В меню используйте крестовину или левый стик для выбора, A для подтверждения и B для возврата.</p></div>`
}

function hud() {
  return `<div><h3>Во время поездки</h3>
    ${toggle('guide', 'Подсказки трассы', settings.guide)}
    ${toggle('stats', 'FPS и диагностика сети', settings.stats)}
  </div><div><h3>Как читать диагностику</h3>
    <p><b>Кадр P95</b> показывает время, в которое уложились 95% кадров за последние две секунды. Пока замеров мало, показан последний кадр. Если кадры запаздывают при ровном приходе снимков, проверьте графику.</p>
    <p><b>RTT</b> — время от отправки ввода до ответа игры с учётом обработки хостом. «Приход» — средний интервал снимков, «Давность» — сколько прошло после последнего.</p>
    <p><b>Джиттер</b> — разброс времени прихода относительно часов симуляции (P90−P10). Буфер показывает задержку отображения дальних машин.</p>
    <p><b>Пропуски №</b> — номера, не попавшие в проигрывание с включения диагностики. Среди них бывают намеренно отброшенные устаревшие снимки.</p>
    <p><b>Очередь ↑</b> показывает, сколько байт ждут отправки на устройстве. У хоста это сумма по гостям. Рост очереди означает, что отправитель не успевает.</p>
    <p><b>Долгий цикл хоста</b> учитывает симуляцию и отправку одного обновления целиком. Прочерк означает, что данных нет.</p></div>`
}

export function options() {
  const panels = { graphics: graphicsPanel, sound, controls, camera, keys, interface: hud }
  return `<div class="options">
    <div class="options-heading"><h2>Настройки</h2><span>${icon('check')} Изменения применяются сразу</span></div>
    <nav role="tablist" aria-label="Разделы настроек">${tabs
      .map(
        ([id, name, glyph]) =>
          `<button role="tab" id="tab-${id}" data-options-tab="${id}" aria-controls="panel-${id}">${icon(glyph)}${name}</button>`,
      )
      .join('')}</nav>
    <div class="options-body">${tabs
      .map(
        ([id]) =>
          `<section id="panel-${id}" role="tabpanel" aria-labelledby="tab-${id}" hidden>${panels[id]()}</section>`,
      )
      .join('')}</div>
    <div class="options-foot">
      <button data-act="defaults">${icon('history')} <span>Сбросить все настройки</span></button>
      <span><kbd>Q</kbd><kbd>E</kbd> Разделы <kbd>Esc</kbd> Назад</span>
    </div></div>`
}

export function mountOptions(ui: HTMLElement, active: string | undefined, blocked: () => boolean) {
  const root = ui.querySelector<HTMLElement>('.options')!
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-options-tab]')]
  const reset = root.querySelector<HTMLButtonElement>('[data-act="defaults"]')!
  const activate = (tab: HTMLButtonElement) => {
    for (const item of buttons) {
      const selected = item === tab
      item.setAttribute('aria-selected', String(selected))
      item.tabIndex = selected ? 0 : -1
      root.querySelector<HTMLElement>('#' + item.getAttribute('aria-controls'))!.hidden = !selected
    }
    tab.focus({ preventScroll: true })
    tab.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }
  for (const tab of buttons)
    tab.onclick = () => {
      if (!blocked()) activate(tab)
    }
  root.onkeydown = (e) => {
    if (blocked() || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
    const onTab = e.target instanceof HTMLElement && e.target.matches('[role=tab]')
    const next = e.code === 'KeyE' || (onTab && e.key === 'ArrowRight')
    const prev = e.code === 'KeyQ' || (onTab && e.key === 'ArrowLeft')
    const index = buttons.findIndex((b) => b.getAttribute('aria-selected') === 'true')
    if (next || prev) activate(buttons[(index + (next ? 1 : -1) + buttons.length) % buttons.length])
    else if (onTab && e.key === 'Home') activate(buttons[0])
    else if (onTab && e.key === 'End') activate(buttons[buttons.length - 1])
    else if (e.key === 'Escape' && reset.hasAttribute('data-confirm')) buttons[index].focus()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  reset.onclick = (e) => {
    if (reset.hasAttribute('data-confirm')) return
    e.stopPropagation()
    reset.focus()
    reset.setAttribute('data-confirm', '')
    reset.querySelector('span')!.textContent = 'Подтвердить сброс всех настроек'
  }
  reset.onblur = () => {
    reset.removeAttribute('data-confirm')
    reset.querySelector('span')!.textContent = 'Сбросить все настройки'
  }
  activate(buttons.find((b) => b.dataset.optionsTab === active) ?? buttons[0])
  mountPreview(root)
}

export function syncKeys(ui: HTMLElement) {
  for (const key of ui.querySelectorAll<HTMLElement>('[data-binding]')) {
    key.textContent = keyText(key.dataset.binding as Key)
  }
}
