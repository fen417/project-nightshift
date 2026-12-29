import { settings } from '../settings'
import { weatherNames } from '../../shared/weather'
import { effectiveGraphics, editGraphics, selectGraphics, type GraphicControl } from '../graphicsProfile'
import { resolutionNames, displayScale } from '../rendering/renderBudget'
import { select, slider, toggle, updateSlider } from './optionRows'
import { comparison } from './graphicsPreview'

const tiers = ['Low', 'Medium', 'High', 'Ultra']

export function graphicsPanel() {
  const g = effectiveGraphics(settings)
  return `<div data-graphics>
    <h3>Изображение</h3>
    ${select('quality', 'Профиль графики', [...tiers, 'Свой'], settings.customActive ? 4 : settings.quality)}
    ${select('resolution', 'Разрешение рендера', resolutionNames, settings.resolution)}
    ${slider('renderPercent', 'Масштаб экрана', 50, 150, 5, '%')}
    ${toggle('adaptive', 'Динамическое разрешение', settings.adaptive)}
    <small data-render-size></small>

    <h3>Город и машины</h3>
    ${select('environment', 'Дальность и детализация', tiers, g.environment)}
    ${select('traffic', 'Машины и трафик', ['Low', 'Medium', 'High · до 2', 'Ultra · до 4'], g.traffic)}
    ${select('asphalt', 'Дорожное покрытие', tiers, g.asphalt)}
    ${toggle('surfacePbr', 'Материалы фасадов и кузовов', g.surfacePbr)}
    ${toggle('coatProbes', 'Отражения на кузове', g.coatProbes)}
    ${toggle('coachworkFilm', 'Вода и грязь на кузове', g.coachworkFilm)}
    ${toggle('mechanicalFx', 'Выхлоп и нагрев тормозов', g.mechanicalFx)}

    <h3>Погода</h3>
    ${select('weather', 'Погода в одиночной игре', weatherNames, settings.weather)}
    ${select('particles', 'Дождь и частицы', tiers, g.particles)}
    ${toggle('wetFinish', 'Плёнка воды и лужи', g.wetFinish)}
    ${toggle('tyreSpray', 'Брызги от колёс', g.tyreSpray)}
    ${toggle('windscreen', 'Капли и дворники', settings.windscreen)}

    <h3>Свет и тени</h3>
    ${select('mirrors', 'Отражения и зеркала', ['Выкл.', 'Низкие', 'Высокие', 'Ультра'], g.mirrors)}
    ${toggle('ssr', 'Отражения на дороге · SSR', g.ssr)}
    ${select('shadow', 'Динамические тени', ['Выкл.', '512 px', '1024 px'], g.shadow)}
    ${toggle('ao', 'Контактные тени · SSAO / GTAO', g.ao)}
    ${toggle('fixtureLight', 'Свет фар и витрин', g.fixtureLight)}
    ${toggle('headShadows', 'Тени от фар', g.headShadows)}
    ${toggle('indirect', 'Непрямой свет', g.indirect)}
    ${toggle('districtPracticals', 'Свет районов и стоп-сигналов', g.districtPracticals)}
    ${toggle('lightHaze', 'Дымка у фонарей', g.lightHaze)}

    <h3>Эффекты камеры</h3>
    ${toggle('nightGrade', 'Ночная цветокоррекция', g.nightGrade)}
    ${select('filmStock', 'Палитра улиц', ['Лиора · неон', 'Янтарь', 'Синий час', 'Нейтральная'], g.filmStock)}
    ${toggle('bloom', 'Свечение огней · Bloom', g.bloom)}
    ${toggle('lensGlare', 'Блики объектива', g.lensGlare)}
    ${toggle('speedFov', 'Угол обзора на скорости', g.speedFov)}
    ${toggle('speedBlur', 'Размытие на скорости', g.speedBlur)}
    ${toggle('roadShake', 'Вибрация камеры', g.roadShake)}

    <h3>Сглаживание</h3>
    ${select('temporal', 'Временное · TAA', ['Выкл.', 'TAA', 'TAA · 75% → 100%'], g.temporal)}
    ${toggle('fxaa', 'Сглаживание · FXAA', g.fxaa)}
    ${select('msaa', 'Аппаратное · MSAA', ['Выкл.', '2×', '4×'], g.msaa)}
  </div>${comparison()}`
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
  updateSlider(percent)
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
      ? `3D-кадр ${cv.width} × ${cv.height} · окно ${w} × ${h}`
      : `Целевой кадр ${Math.floor(w / scale)} × ${Math.floor(h / scale)} · окно ${w} × ${h}`
}
export function changeGraphics(el: HTMLInputElement) {
  const detail = el.dataset.detail as GraphicControl | undefined,
    key = el.dataset.opt
  if (detail) editGraphics(settings, detail, el.type === 'checkbox' ? el.checked : Number(el.value))
  else if (key === 'quality') selectGraphics(settings, Number(el.value))
  else if (key === 'resolution') settings.resolution = Number(el.value)
  else if (key === 'renderPercent') settings.renderPercent = Number(el.value)
  else if (key === 'adaptive') settings.adaptive = el.checked
  else return false
  return true
}
