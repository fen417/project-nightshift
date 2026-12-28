import { options } from '../../shared/customization'
import { readPrintImage } from '../../shared/printImage'
import {
  cleanCaption,
  flipX,
  flipY,
  graphicLimit,
  isGlass,
  monochrome,
  onPanel,
  paired,
  panelKeys,
  panels,
  templates,
  twin,
  typefaces,
  type Graphic,
} from '../../shared/graphics'
import { coatings, marks } from '../../shared/garageStudio'
import { drawGraphic } from '../rendering/printArt'
import { makePrint, type PrintProject } from './printProject'
const paths: Record<string, string> = {
  undo: 'M9 4 3 10l6 6M4 10h11a6 6 0 1 1 0 12h-4',
  redo: 'M15 4l6 6-6 6m5-6H9a6 6 0 1 0 0 12h4',
  text: 'M4 8V4h16v4m-8-3v15m-4 0h8',
  pen: 'M4 15 16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1Zm10-10 5 5',
  copy: 'M9 8h12v13H9zM4 16H3V3h12v1',
  delete: 'M3 6h18M9 5V3h6v2m3 2-1 14H7L6 7m4 3v7m4-7v7',
  center: 'M12 2v5m0 10v5M2 12h5m10 0h5M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0',
  mirror: 'M12 3v3m0 5v2m0 5v3M3 18h5V6L3 18Zm18 0h-5V6l5 12Z',
  flip: 'M3 12h3m5 0h2m5 0h3M6 3v5h12L6 3Zm0 18v-5h12L6 21Z',
  prev: 'm15 5-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  lock: 'M6 10h12v10H6ZM8 9V6a4 4 0 0 1 8 0v3',
  unlock: 'M6 10h12v10H6ZM8 9V6a4 4 0 0 1 8 0',
  above: 'M12 21V6m-6 6 6-6 6 6M4 2h16',
  below: 'M12 3v15m-6-6 6 6 6-6M4 22h16',
  search: 'M3 10a7 7 0 1 1 14 0 7 7 0 1 1-14 0m12 5 6 6',
  zoom: 'M3 10a7 7 0 1 1 14 0 7 7 0 1 1-14 0m12 5 6 6M7 10h6M10 7v6',
  shift: 'M5 7h15l-4-4m4 14H4l4 4',
  image: 'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M16 8a1 1 0 1 0 .01 0',
  plus: 'M12 4v16M4 12h16',
}
const glyph = (key: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`
const tool = (key: string, title: string, label = '', symbol = key, chosen = false) =>
  `<button data-ink="${key}" title="${title}" aria-label="${title}" ${chosen ? 'aria-pressed="true"' : ''}>${glyph(symbol)}${label ? `<span>${label}</span>` : ''}</button>`
const optionsOf = (selected: string, glass: boolean) =>
  panelKeys
    .filter((k) => isGlass(k) === glass)
    .map((k) => `<option value="${k}" ${selected === k ? 'selected' : ''}>${panels[k]}</option>`)
    .join('')
const panelOptions = (selected: string) =>
  `<optgroup label="Кузов">${optionsOf(selected, false)}</optgroup><optgroup label="Стёкла">${optionsOf(selected, true)}</optgroup>`
export const printName = (s: string) => {
  const id = Number(s.slice(1))
  switch (s[0]) {
    case 'v':
      return marks[id]
    case 'f':
      return options.vinyl[id + 1]
    case 's':
      return options.sticker[id + 1]
    case 't':
      return templates[id]
    case 'w':
      return 'Свой текст'
    case 'i':
      return 'Своё изображение'
    default:
      return 'Рисунок от руки'
  }
}
const groups = [
  ['t', templates.length, 0],
  ['f', options.vinyl.length - 2, 1],
  ['s', options.sticker.length - 2, 1],
  ['v', marks.length, 0],
] as const
const collection = groups.flatMap(([prefix, n, first]) =>
  Array.from({ length: n }, (_, i) => prefix + (i + first)),
)
const catalog = collection
  .map(
    (key) => `<button data-ink="add.${key}" data-print="${key}" title="Добавить · ${printName(key)}">
  <canvas width="256" height="70" aria-hidden="true"></canvas><span>${printName(key)}</span></button>`,
  )
  .join('')
export function drawThumbnails(root: HTMLElement) {
  for (const tile of root.querySelectorAll<HTMLElement>('[data-print]:not([hidden])')) {
    const canvas = tile.querySelector('canvas')!
    if (canvas.dataset.painted) continue
    canvas.dataset.painted = '1'
    const g = canvas.getContext('2d')!
    g.translate(128, 35)
    g.scale(0.37, 0.37)
    drawGraphic(g, { ...makePrint('left', tile.dataset.print!), w: 640, h: 160 })
  }
}
export const workspace = (
  p: PrintProject,
) => `<section class="print-studio" aria-label="Редактор графики" data-dock="library">
  <aside class="ink-library ink-pane">
    <div class="ink-heading"><h3>Графика</h3><span data-ink-count>${p.items.length} / ${graphicLimit}</span></div>
    <div class="ink-add">${tool('text', 'Добавить текст', 'Текст')}${tool('pen', 'Рисовать от руки', 'Кисть')}${tool('image', 'Загрузить свой PNG, JPG или WebP', 'Файл')}<input data-ink-import type="file" accept="image/png,image/jpeg,image/webp" hidden></div>
    <label class="ink-search">${glyph('search')}<input data-ink-search type="search" placeholder="Поиск по библиотеке" aria-label="Поиск по библиотеке" autocomplete="off"></label>
    <div class="ink-filters" aria-label="Фильтры каталога">
      ${[
        ['all', 'Все'],
        ['tf', 'Шаблоны'],
        ['s', 'Знаки'],
        ['v', 'Фигуры'],
      ]
        .map(([key, name]) => `<button data-ink="filter.${key}">${name}</button>`)
        .join('')}
    </div>
    <div class="ink-grid">${catalog}<small hidden>Нет совпадений</small></div>
  </aside>
  <div class="ink-center">
    <div class="bench-view"><div class="ink-view-caption" data-ink-caption></div></div>
    <div class="ink-board ink-pane">
      <div class="ink-bar">
        <button data-ink="body">Кузов</button><button data-ink="glass">Стёкла</button>
        <select data-ink-panel aria-label="Рабочая поверхность">${panelOptions(p.panel)}</select>
        ${tool('zoom', 'Масштаб поля · 1×, 2×, 4×. Можно крутить колесо мыши', '1×')}
        ${tool('undo', 'Отменить · Ctrl+Z')}${tool('redo', 'Повторить · Ctrl+Y')}
      </div>
      <div class="ink-desk"><canvas tabindex="0" data-ink-board aria-label="Поле рисунка. Выберите рисунок и перетащите или перемещайте его стрелками"></canvas></div>
      <div class="ink-foot"><span data-ink-hint></span><button data-ink="clear">Очистить всё</button></div>
    </div>
  </div>
  <div class="ink-dock"><button data-ink="dock.library">Библиотека</button><button data-ink="dock.edit">Правка</button></div>
  <aside class="ink-properties ink-pane" aria-label="Свойства рисунка"></aside>
</section>`
export const values = [
  ['x', 'X', -500, 500, '', 1],
  ['y', 'Y', -500, 500, '', 1],
  ['w', 'Ширина', 10, 7200, 'мм', 1],
  ['h', 'Высота', 10, 7200, 'мм', 1],
  ['angle', 'Угол', -180, 180, '°', 1],
  ['opacity', 'Видимость', 1, 100, '%', 1],
] as const
const field = (g: Graphic, [k, name, min, max, suffix, step]: (typeof values)[number], range = false) => {
  const attrs = `data-ink-field="${k}" min="${min}" max="${max}" step="${step}" aria-label="${name}" value="${g[k]}"`
  return `<label class="ink-field"><span>${name}</span>${range ? `<input type="range" ${attrs}>` : ''}
    <b><input type="number" inputmode="numeric" ${attrs}>${suffix}</b></label>`
}
const swatches = () =>
  `<div class="ink-swatches">${coatings.map((c, i) => `<button data-ink="swatch.${i}" aria-label="Цвет ${c}" style="--ink:${c}"></button>`).join('')}</div>`
const color = (key: string, col: string, name: string, choose = false) =>
  `<div class="ink-color"><input data-ink-field="${key}" type="color" value="${col}" aria-label="${name}">${choose ? `<button data-ink="target.${key}" title="Выбрать цвет из палитры">${name}</button>` : `<span>${name}</span>`}</div>`
export function properties(p: PrintProject) {
  const g = p.current
  if (p.drawing)
    return `<div class="ink-heading"><h3>Кисть</h3></div>
    <p>Рисуйте на поле под машиной. Каждый штрих можно передвинуть и изменить.</p>
    <label class="ink-field"><span>Толщина</span><input type="range" min="2" max="128" step="2" data-ink-field="brush" value="${p.brush}" aria-label="Толщина кисти"><output data-ink-width>${p.brush} мм</output></label>
    ${color('pen', p.ink, 'Цвет кисти')}${swatches()}
    <button class="ink-done" data-ink="pen">Завершить рисунок</button>`
  if (!g)
    return `<div class="ink-heading"><h3>Поверхность</h3></div>
    <p>Выберите деталь и нажмите на рисунок в библиотеке. Его можно перетащить на машине или на поле внизу.</p>
    ${[false, true]
      .map(
        (glass) =>
          `<h4>${glass ? 'Стёкла' : 'Кузов'}</h4><div class="ink-panels">${panelKeys
            .filter((key) => isGlass(key) === glass)
            .map(
              (key) =>
                `<button data-ink="show.${key}" aria-pressed="${key === p.panel}">${panels[key]}</button>`,
            )
            .join('')}</div>`,
      )
      .join('')}`
  const hasText = g.art[0] === 'w',
    logo = g.art[0] === 's' || g.art === 'img'
  const twoTone = g.art[0] === 't' || (g.art[0] === 'f' && g.art !== 'f1' && g.art !== 'f3') || g.art === 'w4'
  const image = g.art === 'img' ? readPrintImage(g.data) : undefined
  const several = p.items.filter((i) => onPanel(i, p.panel)).length > 1
  return `<div class="ink-heading"><h3>${printName(g.art)}</h3>${several ? tool('prev', 'Предыдущий рисунок') + tool('next', 'Следующий рисунок') : ''}</div>
    <div class="ink-actions">${tool('copy', 'Дублировать · Ctrl+D', 'Копия')}${tool('center', 'По центру')}${tool('delete', 'Удалить · Delete', 'Удалить')}</div>
    ${image ? `<small class="ink-meta">${image.width} × ${image.height} пикс. · до 16 цветов</small>` : ''}
    ${
      hasText
        ? `<div class="ink-type"><input data-ink-field="data" type="text" maxlength="28" placeholder="Ваш текст" aria-label="Текст надписи" value="${cleanCaption(g.data)}" autocomplete="off" spellcheck="false">
      <select data-ink-font aria-label="Шрифт">${typefaces.map((f, i) => `<option value="w${i}" ${g.art === 'w' + i ? 'selected' : ''}>${f}</option>`).join('')}</select></div>`
        : ''
    }
    <div class="ink-colors">${color('color', g.color, 'Цвет', twoTone)}${twoTone ? color('accent', g.accent, 'Акцент', true) : ''}${logo ? `<button data-ink="original" aria-pressed="${!(g.flags & monochrome)}">Оригинал</button>` : ''}</div>
    ${swatches()}
    <div class="ink-measures">
      ${field(g, values[2])}${tool('lock', p.lock ? 'Разомкнуть пропорции' : 'Сохранить пропорции', '', p.lock ? 'lock' : 'unlock', p.lock)}${field(g, values[3])}
    </div>
    ${field(g, values[4], true)}${field(g, values[5], true)}
    <div class="ink-pos">${field(g, values[0])}${field(g, values[1])}</div>
    <div class="ink-order">
      ${tool('mirror', 'Отразить по горизонтали', '', 'mirror', !!(g.flags & flipX))}
      ${tool('flip', 'Отразить по вертикали', '', 'flip', !!(g.flags & flipY))}
      ${tool('above', 'На передний план')}${tool('below', 'На задний план')}
    </div>
    ${twin[p.panel] ? `<button class="ink-pair" data-ink="pair" aria-pressed="${!!(g.flags & paired)}">${glyph('shift')}На обе стороны</button>` : ''}
    <label class="ink-move">Перенести<select data-ink-move aria-label="Перенести рисунок на другую поверхность">${panelOptions(p.panel)}</select></label>`
}
