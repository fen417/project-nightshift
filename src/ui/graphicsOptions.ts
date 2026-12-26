import { settings, write } from '../settings'
import { effectiveGraphics, editGraphics, selectGraphics, type GraphicControl } from '../graphicsProfile'
import { resolutionNames, displayScale } from '../rendering/renderBudget'

const tiers = ['Low', 'Medium', 'High', 'Ultra']
const fields: [GraphicControl, string, string[] | null][] = [
  ['environment', 'Окружение: дальность и детализация', tiers],
  [
    'traffic',
    'Автомобили и ближний трафик',
    ['Low', 'Medium', 'High · до 2 в трафике', 'Ultra · до 4 в трафике'],
  ],
  ['asphalt', 'Материалы дорожного полотна', tiers],
  ['particles', 'Дождь и атмосферные частицы', tiers],
  ['mirrors', 'Планарные отражения и зеркала', ['Выкл.', 'Низкие', 'Высокие', 'Ультра']],
  ['shadow', 'Локальные динамические тени', ['Выкл.', '512 px', '1024 px']],
  ['ao', 'Контактные тени (SSAO / GTAO)', null],
  ['ssr', 'Экранные отражения мокрой дороги (SSR)', null],
  ['bloom', 'Свечение ярких источников (bloom)', null],
  ['indirect', 'Непрямой свет (High и Ultra)', null],
  ['headShadows', 'Тени от фар (High и Ultra)', null],
  ['fixtureLight', 'Фары с отсечкой и свет от витрин', null],
  ['coatProbes', 'Отражения районов и гаража', null],
  ['districtPracticals', 'Свет районов и отражения стоп-сигналов', null],
  ['coachworkFilm', 'Дорожная грязь и оседание воды на кузове', null],
  ['mechanicalFx', 'Пар выхлопа и нагрев тормозных дисков', null],
  ['wetFinish', 'Плёнка воды, лужи и высыхание', null],
  ['surfacePbr', 'Физические материалы фасадов и кузовов', null],
  ['lightHaze', 'Объёмная дымка у фонарей', null],
  ['nightGrade', 'Ночная цветокоррекция', null],
  ['filmStock', 'Палитра ночных улиц', ['Лиора · неон', 'Янтарь', 'Синий час', 'Нейтральная']],
  ['lensGlare', 'Блики объектива (со свечением)', null],
  ['speedFov', 'Расширение угла обзора на скорости', null],
  ['speedBlur', 'Размытие периферии на скорости (камера сзади)', null],
  ['roadShake', 'Вибрация камеры от дороги и ударов', null],
  ['tyreSpray', 'Брызги от колёс', null],
  ['temporal', 'Временное сглаживание', ['Выкл.', 'TAA', 'TAA · 75% → 100% (эксперимент)']],
  ['fxaa', 'FXAA без TAA', null],
  ['msaa', 'Аппаратное сглаживание MSAA', ['Выкл.', '2×', '4×']],
]
const option = (s: string, i: number, selected: number) =>
  `<option value="${i}" ${i === selected ? 'selected' : ''}>${s}</option>`
export function graphicsPanel() {
  const g = effectiveGraphics(settings)
  return `<div data-graphics><label class="line">Профиль<select data-opt="quality">${[...tiers, 'Свой'].map((t, i) => option(t, i, settings.customActive ? 4 : settings.quality)).join('')}</select></label>
 <details class="camera-settings" open><summary>Разрешение 3D-игры</summary>
 <label class="line">Разрешение рендера<select data-opt="resolution">${resolutionNames.map((t, i) => option(t, i, settings.resolution)).join('')}</select></label>
 <label class="line" data-percent>Масштаб экрана<input data-opt="renderPercent" type="range" min="50" max="150" step="5" value="${settings.renderPercent}"><output>${settings.renderPercent}%</output></label>
 <label class="line">Динамическое разрешение<input data-opt="adaptive" type="checkbox" ${settings.adaptive ? 'checked' : ''}></label>
 <small data-render-size aria-live="off"></small><small>Меняется только 3D-кадр, не размер окна и не текст HUD. В режиме «По профилю» динамика может снижать разрешение; остальные режимы фиксированы.</small></details>
 <details class="camera-settings"><summary>Детальные настройки графики</summary>
 ${fields.map(([k, title, labels]) => `<label class="line">${title}${labels ? `<select data-detail="${k}">${labels.map((s, i) => option(s, i, Number(g[k]))).join('')}</select>` : `<input type="checkbox" data-detail="${k}" ${g[k] ? 'checked' : ''}>`}</label>`).join('')}
 <small>Изменение отдельного эффекта создаёт профиль «Свой». Он сохраняется при переключении профилей. Контактные тени, объёмный свет и SSR требуют поддержки WebGL 2 и глубины. TAA использует историю кадров и заменяет FXAA и MSAA. В экспериментальном режиме каждая сторона 3D-сцены уменьшается до 75%, а изображение восстанавливается до выбранного разрешения. В гараже, фоторежиме, при выводе свыше 4,2 Мп или без поддержки TAA действует настройка FXAA. MSAA работает без TAA, контактных теней, объёмного света, SSR и фоторежима. Палитра применяется при включённой ночной цветокоррекции на Medium и выше.</small></details></div>`
}
export function syncGraphics(root: ParentNode, actual = false) {
  const box = root.querySelector<HTMLElement>('[data-graphics]')
  if (!box) return
  const g = effectiveGraphics(settings)
  const preset = box.querySelector<HTMLSelectElement>('[data-opt=quality]')!
  preset.value = String(settings.customActive ? 4 : settings.quality)
  for (const el of box.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-detail]')) {
    const k = el.dataset.detail as GraphicControl
    if (el instanceof HTMLInputElement) el.checked = !!g[k]
    else el.value = String(g[k])
  }
  const adaptive = box.querySelector<HTMLInputElement>('[data-opt=adaptive]')!
  adaptive.disabled = settings.resolution !== 0
  adaptive.checked = settings.resolution === 0 && settings.adaptive
  const percent = box.querySelector<HTMLInputElement>('[data-opt=renderPercent]')!
  percent.disabled = settings.resolution !== 8
  percent.parentElement!.hidden = settings.resolution !== 8
  percent.parentElement!.style.display = percent.disabled ? 'none' : ''
  percent.nextElementSibling!.textContent = settings.renderPercent + '%'
  const cv = document.querySelector<HTMLCanvasElement>('#game'),
    w = cv?.clientWidth || innerWidth,
    h = cv?.clientHeight || innerHeight,
    scale = displayScale(
      settings.resolution,
      settings.renderPercent,
      settings.quality,
      w,
      h,
      devicePixelRatio,
      16384,
    )
  box.querySelector('[data-render-size]')!.textContent =
    actual && cv && !cv.hidden && cv.clientWidth > 0
      ? `3D-кадр: ${cv.width} × ${cv.height} · окно: ${w} × ${h}`
      : `Цель в игре: ${Math.floor(w / scale)} × ${Math.floor(h / scale)} · окно: ${w} × ${h}`
}
export function changeGraphics(el: HTMLInputElement) {
  const detail = el.dataset.detail as GraphicControl | undefined,
    key = el.dataset.opt
  if (detail && fields.some((f) => f[0] === detail))
    editGraphics(settings, detail, el.type === 'checkbox' ? el.checked : Number(el.value))
  else if (key === 'quality') selectGraphics(settings, Number(el.value))
  else if (key === 'resolution') settings.resolution = Number(el.value)
  else if (key === 'renderPercent') settings.renderPercent = Number(el.value)
  else if (key === 'adaptive') settings.adaptive = el.checked
  else return false
  write('settings', settings)
  return true
}
