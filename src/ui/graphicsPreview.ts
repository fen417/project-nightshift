import { graphicsHints, type PreviewKey } from './graphicsHints'
import { settings } from '../settings'
import { icon } from './icons'

export function comparison() {
  return `<aside data-preview aria-label="Сравнение графики">
    <div class="preview-frame">
      <div class="preview-left"><img alt="" draggable="false"><span></span></div>
      <div class="preview-right"><img alt="" draggable="false"><span></span></div>
      <div class="preview-divider">${icon('go')}${icon('go')}</div>
      <input type="range" min="0" max="100" value="43" aria-label="Граница сравнения">
    </div>
    <div class="preview-copy" aria-live="polite" aria-atomic="true">
      <div class="preview-heading"><h4></h4><b></b></div>
      <p></p><small></small>
    </div>
  </aside>`
}

// Fixed camera pairs from Liora. Only the two visible WebPs load on demand.
// Most pairs share the same Ultra frame. The custom profile uses its base tier.
// Always compare distinct settings, including when the lowest level is selected.
type Pair = [left: string, right: string, before: string, after: string]
function examples(key: PreviewKey, value: number): Pair {
  switch (key) {
    case 'quality': {
      const base = settings.customSaved ? settings.customRecipe.base : settings.quality
      const tier = (value === 4 ? base : value) || 3
      return [
        'quality0',
        tier === 3 ? 'ultra' : 'quality' + tier,
        'Low',
        ['Low', 'Medium', 'High', 'Ultra'][tier],
      ]
    }
    case 'filmStock':
      return [
        'ultra',
        'filmStock' + (value || 1),
        'Лиора · неон',
        ['Янтарь', 'Янтарь', 'Синий час', 'Нейтральная'][value],
      ]
    case 'weather': {
      const index = value > 0 && value < 5 ? value : 2
      return [
        'weather0',
        index === 2 ? 'ultra' : 'weather' + index,
        'Ясно',
        ['Ясно', 'Облачно', 'Дождь', 'Ливень', 'Туман'][index],
      ]
    }
    case 'adaptive':
      return ['lowres', 'native', 'Снижение', 'Исходное']
    case 'resolution':
    case 'renderPercent':
      return ['lowres', 'ultra', '50%', '150%']
    case 'windscreen':
    case 'tyreSpray':
    case 'headShadows':
      return [key + '0', key + '1', 'Выкл.', 'Вкл.']
    case 'indirect':
      return ['ultra', 'indirect1', 'Выкл.', 'Вкл.']
    case 'roadShake':
      return ['speed1', 'speed1', 'Выкл.', 'Вкл.']
    case 'speedFov':
    case 'speedBlur':
      return [key + '0', 'speed1', 'Выкл.', 'Вкл.']
    case 'temporal':
      return ['aaOff', value === 2 ? 'aaTaa75' : 'aaTaa', 'Выкл.', value === 2 ? 'TAA · 75%' : 'TAA']
    case 'fxaa':
      return ['aaOff', 'aaFxaa', 'Выкл.', 'Вкл.']
    case 'msaa':
      return ['aaOff', value === 1 ? 'aaMsaa2' : 'aaMsaa4', 'Выкл.', value === 1 ? '2×' : '4×']
    case 'environment':
    case 'particles':
    case 'asphalt':
    case 'traffic': {
      const level = value || 3
      return [
        key + '0',
        level === 3 && key !== 'traffic' ? 'ultra' : key + level,
        'Low',
        ['Low', 'Medium', 'High', 'Ultra'][level],
      ]
    }
    case 'mirrors':
      return [
        'mirrors0',
        value && value < 3 ? 'mirrors' + value : 'ultra',
        'Выкл.',
        ['Ультра', 'Низкие', 'Высокие', 'Ультра'][value],
      ]
    case 'shadow':
      return ['shadow0', value === 1 ? 'shadow1' : 'ultra', 'Выкл.', value === 1 ? '512 px' : '1024 px']
    default:
      return [key + '0', 'ultra', 'Выкл.', 'Вкл.']
  }
}

export function mountPreview(root: HTMLElement) {
  const list = root.querySelector<HTMLElement>('[data-graphics]')!
  const preview = root.querySelector<HTMLElement>('[data-preview]')!
  const sides = preview.querySelectorAll<HTMLImageElement>('img')
  const split = preview.querySelector('input')!
  const divide = () => preview.style.setProperty('--split', split.value + '%')
  split.oninput = divide
  divide()

  let current: HTMLElement | undefined
  function show(row: HTMLElement, refresh = false) {
    if (!refresh && current === row) return
    const field = row.querySelector<HTMLInputElement | HTMLSelectElement>('input,select')!
    const key = (field.dataset.detail ?? field.dataset.opt) as PreviewKey
    const { description, note } = graphicsHints[key]
    current?.classList.remove('preview-active')
    current = row
    current.classList.add('preview-active')
    preview.dataset.preview = key
    preview.scrollTop = 0
    const selected =
      field instanceof HTMLSelectElement
        ? field.selectedOptions[0].text
        : field.type === 'checkbox'
          ? field.checked
            ? 'Вкл.'
            : 'Выкл.'
          : field.value + '%'
    const [left, right, before, after] = examples(key, Number(field.value))
    for (const [i, name] of [left, right].entries()) {
      const src = new URL(`../../assets/graphics/${name}.webp`, import.meta.url).href
      if (sides[i].src !== src) sides[i].src = src
      const badge = sides[i].nextElementSibling!
      const caption = i ? after : before
      badge.textContent = caption
      badge.classList.toggle('current', selected === caption || selected.startsWith(caption + ' ·'))
    }
    split.setAttribute('aria-label', `Сравнение. Слева ${before}, справа ${after}`)
    preview.querySelector('h4')!.textContent = row.firstElementChild!.textContent
    preview.querySelector('b')!.textContent = selected
    preview.querySelector('p')!.textContent = description
    preview.querySelector('small')!.textContent =
      key === 'quality' && field.value === '4'
        ? 'На снимке показан базовый профиль. Чтобы сравнить отдельные эффекты, выберите их в списке.'
        : (note ?? '')
  }

  // Focusing an offscreen control scrolls the list under a stationary cursor.
  // Ignore those pointerenter events until the player uses the pointer again.
  let navigating = false
  list.addEventListener(
    'wheel',
    () => {
      navigating = false
    },
    { passive: true },
  )
  for (const row of list.querySelectorAll<HTMLElement>('.option-row')) {
    row.onpointerenter = () => {
      if (!navigating) show(row)
    }
    row.onpointermove = row.onpointerdown = () => {
      navigating = false
      show(row)
    }
    row.addEventListener('focusin', () => {
      navigating = true
      show(row)
    })
    row.oninput = () => {
      navigating = true
      show(row, true)
    }
  }
  show(list.querySelector<HTMLElement>('.option-row')!)
}
