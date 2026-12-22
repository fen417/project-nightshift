import './ui/photo.css'
import type { Session } from '../shared/session'
import { PhotoCamera, frameCrop, looks, type Shot, type Look } from './rendering/photoCamera'
import { icon } from './ui/icons'
import type { View } from './rendering/view'

const shots = [
  ['front', 'Фас'],
  ['rear', 'Сзади'],
  ['profile', 'Профиль'],
  ['overhead', 'Сверху'],
  ['driver', 'Салон'],
  ['free', 'Полёт'],
] as const
const steps = {
  fov: ['Угол обзора', 16, 94, 1, '°'],
  roll: ['Наклон', -35, 35, 0.5, '°'],
  depth: ['Размытие', 0, 1, 0.01, ''],
  focus: ['Фокус', 0, 60, 0.1, ' м'],
  exposure: ['Экспозиция', -2, 2, 0.05, ' EV'],
  contrast: ['Контраст', 0.55, 1.55, 0.01, ''],
  saturation: ['Насыщенность', 0, 1.85, 0.01, ''],
  warmth: ['Тепло', -1, 1, 0.01, ''],
  vignette: ['Виньетка', 0, 1, 0.01, ''],
  bloom: ['Свечение', 0, 2, 0.01, ''],
  fade: ['Дымка', 0, 0.33, 0.01, ''],
} as const
type Option = keyof typeof steps
const slide = (id: Option) => {
  const [label, min, max, step] = steps[id]
  return `<label>${label} <output></output><input type="range" min="${min}" max="${max}" step="${step}" data-level="${id}" aria-label="${label}"></label>`
}
const button = (arg: string, content: string, title?: string) =>
  `<button data-act="photo.${arg}" ${title ? 'title="' + title + '"' : ''}>${content}</button>`
const groups = [
  ['camera', 'Камера'],
  ['light', 'Цвет'],
  ['frame', 'Кадр'],
]
const ratios = [
  ['Экран', 0],
  ['16:9', 16 / 9],
  ['2.39:1', 2.39],
  ['1:1', 1],
  ['4:5', 0.8],
  ['9:16', 9 / 16],
] as const
const controls = () => `<div class="photo-tools">
  <div class="photo-title">${icon('photo')} <strong>Фоторежим</strong> ${button('exit', icon('back') + ' Назад', 'Esc')}</div>
  <nav class="tool-tabs">${groups.map(([id, title]) => button(id, title)).join('')}</nav>
  <div class="photo-inspector">
    <div data-sheet="camera">
      <div class="shoot-poses">${shots.map(([k, t]) => button(k, t)).join('')}</div>
      ${slide('fov')}${slide('roll')}${slide('depth')}${slide('focus')}
      <div class="lens-buttons">${button('auto', 'Фокус на авто')}${button('center', 'Вернуть камеру')}</div>
    </div>
    <div data-sheet="light" hidden>
      <div class="photo-looks">${Object.entries(looks)
        .map(([k, l]) => button(k, l.name))
        .join('')}</div>
      ${slide('exposure')}${slide('contrast')}${slide('saturation')}${slide('warmth')}${slide('vignette')}${slide('bloom')}${slide('fade')}
    </div>
    <div data-sheet="frame" hidden>
      <h3>Формат</h3>
      <div class="shoot-poses">${ratios.map(([t], i) => button('ratio' + i, t)).join('')}</div>
      <h3>Разрешение</h3>
      <div class="lens-buttons">${button('screen', 'Экран')}${button('high', 'Повышенное')}</div>
      <h3>Композиция</h3>
      <div class="lens-buttons">${button('grid', 'Сетка', 'G')}${button('level', 'Горизонт')}</div>
      <p>Сетка, горизонт и интерфейс останутся за кадром. Сохранится только видимая область.</p>
    </div>
  </div>
  <div class="photo-out">
    <div>${button('reset', 'Сброс', 'R')}${button('hide', 'Скрыть панель', 'H · Нажмите на кадр для возврата')}</div>
    <button class="primary" data-act="photo.save">${icon('photo')} Сохранить PNG <small data-resolution></small></button>
  </div>
</div>
<div class="camera-keys"><strong data-tip></strong><span>Мышь · поворот　 ПКМ · сдвиг　 Колесо · зум</span><span>WASD · движение　 Q / E · высота　 H · скрыть</span></div>
<div class="photo-move">
  ${[
    ['KeyA', '←'],
    ['KeyW', '↑'],
    ['KeyD', '→'],
    ['KeyQ', '−'],
    ['KeyS', '↓'],
    ['KeyE', '+'],
  ]
    .map(([key, name]) => `<button data-move="${key}">${name}</button>`)
    .join('')}
</div>`
type Point = { x: number; y: number }
const length = (p: Point, q: Point) => Math.max(1, Math.hypot(p.x - q.x, p.y - q.y))
const media = (p: Point, q: Point) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })

// Only the camera advances here. Keep the existing pause, HUD, garage or
// replay nodes intact, including focus, listeners and the time scrubber.
export class PhotoMode {
  readonly camera: PhotoCamera
  readonly keys = new Set<string>()
  private root = document.createElement('div')
  private previous = document.createDocumentFragment()
  private active = document.activeElement
  private restoreLook: boolean
  private sheet = 'camera'
  private grid = false
  private level = false
  private hidden = false
  private crop: HTMLElement
  private movements = new Map<number, string>()
  private saving = false
  private buttons: HTMLButtonElement[]
  private sliders: HTMLInputElement[]
  private scrolls: [HTMLElement, number][] = []
  private dirty = 8
  private dimensions = ''
  private focusText = ''
  constructor(
    private ui: HTMLElement,
    private view: View,
    private session: Session,
    private garage: boolean,
    private toast: (msg: string) => void,
  ) {
    const inside = garage ? !!view.inspection : view.cameraIndex === 1 && !view.look
    this.camera = new PhotoCamera(session.player, garage, inside)
    this.restoreLook = view.look
    view.look = false
    view.setPhoto(this.camera)
    this.root.className = 'photo-mode'
    this.root.innerHTML = `<div class="viewfinder"><div class="crop"><div class="thirds"></div><div class="horizon-line"></div></div></div>${controls()}`
    for (const el of ui.querySelectorAll<HTMLElement>('*'))
      if (el.scrollTop > 0) this.scrolls.push([el, el.scrollTop])
    this.previous.append(...ui.childNodes)
    ui.append(this.root)
    this.crop = this.root.querySelector('.crop')!
    this.buttons = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-act]'))
    this.sliders = Array.from(this.root.querySelectorAll<HTMLInputElement>('[data-level]'))
    for (const input of this.sliders) {
      const key = input.dataset.level as Option
      input.oninput = () => {
        if (key === 'focus' || key === 'depth' || key === 'roll' || key === 'fov')
          this.camera[key] = input.valueAsNumber
        else {
          this.camera.grade[key] = input.valueAsNumber
          this.camera.look = undefined
        }
        this.refresh()
      }
    }
    if (view.engine.webGLVersion < 2)
      this.sliders
        .filter((s) => s.dataset.level === 'focus' || s.dataset.level === 'depth')
        .forEach((s) => (s.disabled = true))
    this.gestures()
    this.refresh()
    window.addEventListener('resize', this.invalidate)
  }
  private invalidate = () => {
    this.dirty = 5
    this.dimensions = ''
  }
  private gestures() {
    const area = this.root.querySelector<HTMLElement>('.viewfinder')!
    const points = new Map<number, Point>()
    let pressed: Point | undefined
    area.oncontextmenu = (e) => e.preventDefault()
    area.onpointerdown = (e) => {
      const p = { x: e.clientX, y: e.clientY }
      area.setPointerCapture(e.pointerId)
      points.set(e.pointerId, p)
      pressed = points.size === 1 ? p : undefined
    }
    area.onpointermove = (e) => {
      const old = points.get(e.pointerId)
      if (!old) return
      const p = { x: e.clientX, y: e.clientY },
        dx = p.x - old.x,
        dy = p.y - old.y
      if (pressed && length(pressed, p) > 4) pressed = undefined
      const other = Array.from(points.entries()).find(([id]) => id !== e.pointerId)?.[1]
      if (other) {
        this.camera.zoom(length(other, old) / length(other, p))
        const pre = media(other, old),
          now = media(other, p)
        this.camera.pan(now.x - pre.x, now.y - pre.y)
      } else if (e.buttons === 2 || e.shiftKey) this.camera.pan(dx, dy)
      else this.camera.rotate(dx, dy)
      points.set(e.pointerId, p)
      this.refresh()
    }
    area.onpointerup = (e) => {
      if (!points.delete(e.pointerId)) return
      if (pressed && this.hidden) this.command('hide')
      pressed = undefined
    }
    area.onpointercancel = area.onlostpointercapture = (e) => {
      points.delete(e.pointerId)
      pressed = undefined
    }
    area.onwheel = (e) => {
      e.preventDefault()
      this.camera.zoom(Math.exp(e.deltaY * 0.0012))
      this.refresh()
    }
    for (const key of this.root.querySelectorAll<HTMLElement>('[data-move]')) {
      key.onpointerdown = (e) => {
        key.setPointerCapture(e.pointerId)
        this.movements.set(e.pointerId, key.dataset.move!)
      }
      key.onpointerup =
        key.onpointercancel =
        key.onlostpointercapture =
          (e) => {
            this.movements.delete(e.pointerId)
          }
    }
  }
  private refresh() {
    const c = this.camera
    this.dirty = 4
    this.root.classList.toggle('clean', this.hidden)
    this.crop.classList.toggle('grid', this.grid)
    this.crop.classList.toggle('level', this.level)
    this.crop.style.setProperty('--bank', -c.roll + 'deg')
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-sheet]'))
      el.hidden = this.sheet !== el.dataset.sheet
    for (const el of this.buttons) {
      const key = el.dataset.act!.split('.')[1]
      const active =
        key === this.sheet ||
        key === c.shot ||
        key === c.look ||
        (key === 'grid' && this.grid) ||
        (key === 'level' && this.level) ||
        (key === 'auto' && c.focus === 0) ||
        key === (c.high ? 'high' : 'screen') ||
        key === 'ratio' + ratios.findIndex(([, v]) => v === c.ratio)
      el.classList.toggle('picked', active)
      if (!['save', 'reset', 'exit', 'center', 'hide'].includes(key))
        el.setAttribute('aria-pressed', String(active))
    }
    for (const input of this.sliders) {
      const k = input.dataset.level as Option
      const v = k === 'focus' || k === 'depth' || k === 'roll' || k === 'fov' ? c[k] : c.grade[k]
      input.value = String(v)
      input.previousElementSibling!.textContent =
        k === 'focus' && !v ? 'Авто' : Number(v.toFixed(2)) + steps[k][4]
    }
    this.root.querySelector('[data-tip]')!.textContent = c.cabin
      ? 'Салон'
      : c.free
        ? 'Свободная камера'
        : 'Вокруг автомобиля'
    this.size()
  }
  private size() {
    const canvas = this.view.engine.getRenderingCanvas()!
    const { width, height } = frameCrop(canvas.width, canvas.height, this.camera.ratio)
    const stamp = width + ' × ' + height
    if (this.dimensions !== stamp) {
      this.crop.style.width = (100 * width) / canvas.width + '%'
      this.crop.style.height = (100 * height) / canvas.height + '%'
      this.root.querySelector('[data-resolution]')!.textContent = stamp
      this.dimensions = stamp
    }
  }
  command(arg: string) {
    const c = this.camera
    if (arg === 'save') {
      this.save()
      return
    }
    if (groups.some(([k]) => k === arg)) this.sheet = arg
    else if (Object.hasOwn(looks, arg)) c.tone(arg as Look)
    else if (shots.some(([k]) => k === arg)) c.pose(arg as Shot)
    else if (arg.startsWith('ratio')) c.ratio = ratios[+arg.slice(5)]?.[1] ?? 0
    else if (arg === 'reset') {
      c.reset()
      this.level = this.grid = false
      this.sheet = 'camera'
      c.high = false
      this.view.resize()
    } else if (arg === 'center') c.pose(c.free ? 'front' : c.shot)
    else if (arg === 'hide') {
      this.hidden = !this.hidden
      this.movements.clear()
    } else if (arg === 'auto') c.focus = 0
    else if (arg === 'level') this.level = !this.level
    else if (arg === 'grid') this.grid = !this.grid
    else if (arg === 'high' || arg === 'screen') {
      c.high = arg === 'high'
      this.view.resize()
    }
    this.refresh()
  }
  key(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.target instanceof HTMLInputElement && e.code.startsWith('Arrow')) return
    const cmd: Record<string, string> = { KeyH: 'hide', KeyR: 'reset', KeyG: 'grid', KeyF: 'auto' }
    if (cmd[e.code]) {
      e.preventDefault()
      if (!e.repeat) this.command(cmd[e.code])
    } else if (/^(Key[WASDQE]|Arrow(Left|Right|Up|Down)|Shift(Left|Right))$/.test(e.code)) {
      e.preventDefault()
      this.keys.add(e.code)
    }
  }
  clear() {
    this.keys.clear()
    this.movements.clear()
  }
  frame(dt: number) {
    const c = this.camera,
      s = this.session
    if (this.keys.size || this.movements.size) {
      const held = (k: string) => Number(this.keys.has(k) || Array.from(this.movements.values()).includes(k))
      const d = Math.min(dt, 0.052) * (held('ShiftLeft') || held('ShiftRight') ? 3 : 1)
      const side = held('KeyD') - held('KeyA'),
        forward = held('KeyW') - held('KeyS'),
        up = held('KeyE') - held('KeyQ')
      const x = held('ArrowRight') - held('ArrowLeft'),
        y = held('ArrowDown') - held('ArrowUp')
      if (x || y) c.rotate(x * 404 * d, y * 404 * d)
      const speed = (c.free ? 6.6 : 2.33) * d
      c.move(side * speed, c.free ? forward * speed : 0, up * speed)
      if (!c.free && forward) c.zoom(Math.exp(-d * forward * 0.82))
      this.refresh()
    }
    // Redraw static scenes on movement, resizing or shader/mesh readiness.
    if (
      this.dirty <= 0 &&
      !this.saving &&
      this.view.photoReady &&
      this.view.scene.getWaitingItemsCount() === 0
    )
      return
    this.view.render(0, s.cars, s.weather, s.run, this.garage, s.time)
    this.size()
    const label = (c.focus > 0 ? '' : 'Авто · ') + c.focalPlane.toFixed(1) + ' м'
    if (label !== this.focusText || this.dirty === 4) {
      this.root.querySelector<HTMLInputElement>('[data-level="focus"]')!.previousElementSibling!.textContent =
        label
      this.focusText = label
    }
    this.dirty--
  }
  private save() {
    if (this.saving) return
    if (!this.view.photoReady) return this.toast('Подготовка оптики…')
    this.saving = true
    const canvas = this.view.engine.getRenderingCanvas()!
    // The context has preserveDrawingBuffer=false. Take the crop in the
    // render callback and encode only when the player requests a file.
    this.view.scene.onAfterRenderObservable.addOnce(() => {
      if (!this.root.isConnected) return
      const { width, height, x, y } = frameCrop(canvas.width, canvas.height, this.camera.ratio)
      const crop = document.createElement('canvas')
      crop.width = width
      crop.height = height
      const ctx = crop.getContext('2d')
      if (!ctx) {
        this.saving = false
        this.toast('Не удалось подготовить кадр')
        return
      }
      ctx.drawImage(canvas, x, y, width, height, 0, 0, width, height)
      crop.toBlob((blob) => {
        this.saving = false
        if (!blob) return this.toast('Не удалось получить снимок')
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'nightshift-' + Date.now() + '.png'
        a.click()
        window.setTimeout(() => URL.revokeObjectURL(a.href), 2000)
      }, 'image/png')
    })
  }
  close() {
    window.removeEventListener('resize', this.invalidate)
    this.clear()
    this.view.look = this.restoreLook
    this.view.setPhoto()
    this.ui.replaceChildren(this.previous)
    if (this.active instanceof HTMLElement && this.active.isConnected)
      this.active.focus({ preventScroll: true })
    this.scrolls.forEach(([el, y]) => (el.scrollTop = y))
  }
}
