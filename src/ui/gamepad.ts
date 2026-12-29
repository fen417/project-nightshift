import { currentPad } from '../input'

const enabled =
  'button:not(:disabled),select:not(:disabled),input:not(:disabled):not([type="hidden"]), summary'
type Direction = 'left' | 'right' | 'up' | 'down'
const focusFirst =
  '.tune-track .chosen:enabled,.bench-tabs .chosen,.menu button.sel,.atlas-grid .primary:enabled,.stage-choices .chosen,.results .primary,.sms-actions .primary,.panel .primary,.tabs .chosen, .broadcast nav .chosen,.rooms-tabs [aria-pressed=true],.options [aria-selected=true]'
function pick(root: HTMLElement) {
  const el = document.activeElement
  if (el instanceof HTMLElement && root.contains(el) && el.matches(enabled)) return el
  return root.querySelector<HTMLElement>(focusFirst) ?? root.querySelector<HTMLElement>(enabled)
}
// The atlas can have two controls for a location, e.g. a tab and a map
// marker. Preserve which one the driver was using across a DOM update.
function replacement(root: HTMLElement, source: HTMLElement) {
  if (source.isConnected) return source
  if (!source.dataset.act) return null
  const peers = Array.from(root.querySelectorAll<HTMLElement>('[data-act]')).filter(
    (b) => b.dataset.act === source.dataset.act && b.offsetWidth && b.style.visibility !== 'hidden',
  )
  const kind = '.spot, .district-name'
  return peers.find((b) => b.matches(kind) === source.matches(kind)) ?? peers[0]
}
function move(root: HTMLElement, source: HTMLElement, direction: Direction) {
  // Scrolled rows can overlap the tab bar in viewport coordinates.
  // Traverse the active panel in document order, including off-screen controls.
  if (source.closest('.options') && (direction === 'up' || direction === 'down')) {
    const active = root.querySelector<HTMLElement>('.options [aria-selected=true]')!
    const rows = [
      ...root.querySelectorAll<HTMLElement>(
        '.options section:not([hidden]) :is(input,select,button):enabled',
      ),
    ]
    const reset = root.querySelector<HTMLElement>('[data-act=defaults]')!
    const items = [active, ...rows, reset]
    const index = source.matches('[role=tab]') ? 0 : items.indexOf(source)
    if (index === 0 && direction === 'up') return root.querySelector<HTMLElement>('header button')
    return items[index + (direction === 'up' ? -1 : 1)]
  }
  if (direction === 'down' && source.matches('header button') && root.querySelector('.options'))
    return root.querySelector<HTMLElement>('.options [aria-selected=true]')
  const link = source.getAttribute('data-pad-' + direction)
  const target = link && document.getElementById(link)
  if (target && root.contains(target) && target.matches(enabled)) return target
  const start = source.getBoundingClientRect()
  const x = start.left + start.width * 0.5,
    y = start.top + start.height * 0.5
  const column = direction === 'up' || direction === 'down'
  const sign = direction === 'left' || direction === 'up' ? -1 : 1
  let best = Infinity,
    match: HTMLElement | null = null
  for (const target of root.querySelectorAll<HTMLElement>(enabled)) {
    if (
      target === source ||
      !target.offsetWidth ||
      !target.offsetHeight ||
      target.closest('[hidden]') ||
      target.style.visibility === 'hidden'
    )
      continue
    const rect = target.getBoundingClientRect()
    const dx = rect.left + rect.width * 0.5 - x,
      dy = rect.top + rect.height * 0.5 - y
    const advance = sign * (column ? dy : dx)
    if (advance < 3) continue
    const across = Math.abs(column ? dx : dy)
    const margin = column ? (start.width + rect.width) / 2 : (start.height + rect.height) / 2
    const cost = advance + across * 0.35 + Math.max(0, across - margin) * 3.8
    if (cost < best) {
      best = cost
      match = target
    }
  }
  return match
}
function adjust(node: HTMLElement, sign: number) {
  if (node instanceof HTMLInputElement && node.type === 'range') {
    if (sign > 0) node.stepUp()
    else node.stepDown()
  } else if (node instanceof HTMLSelectElement) {
    node.selectedIndex = Math.max(0, Math.min(node.options.length - 1, node.selectedIndex + sign))
  } else return false
  node.dispatchEvent(new Event('input', { bubbles: true }))
  // A jump menu previews choices with the D-pad, then commits on A.
  if (!node.hasAttribute('data-pad-confirm')) node.dispatchEvent(new Event('change', { bubbles: true }))
  return true
}
function focus(node: HTMLElement) {
  node.focus({ preventScroll: true })
  node.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  if (node.closest('nav.menu')) {
    document.querySelector('.menu .sel')?.classList.remove('sel')
    node.classList.add('sel')
  }
}
// Gamepads have no built-in spatial navigation. Use focusable DOM controls so
// clicks, keyboard activation and the pad share one set of actions.
export function menuPad(ui: HTMLElement, mode: () => string, back: () => void) {
  let pressed: boolean[] = []
  let repeat = 0,
    held = '',
    handle = 0
  let poll = 0,
    previous = ''
  const frame = (now: number) => {
    handle = requestAnimationFrame(frame)
    if (document.hidden || now < poll) return
    const pad = currentPad()
    if (!pad) {
      pressed = []
      poll = now + 400
      return
    }
    const old = pressed
    pressed = pad.buttons.map((b) => b.pressed)
    const page = mode(),
      last = previous
    previous = page
    const tap = (i: number) => pressed[i] && !old[i]
    if ((page === 'joining' || page === 'binding') && tap(1)) back()
    if (['drive', 'loading', 'joining', 'binding'].includes(page)) {
      held = ''
      return
    }
    const x = pad.axes[0] || 0,
      y = pad.axes[1] || 0
    const direction =
      pressed[12] || y < -0.65
        ? 'up'
        : pressed[13] || y > 0.65
          ? 'down'
          : pressed[14] || x < -0.65
            ? 'left'
            : pressed[15] || x > 0.65
              ? 'right'
              : ''
    if (!direction) held = ''
    if (!direction && !tap(0) && !tap(1) && !tap(8) && !tap(9)) return
    if (
      tap(1) ||
      (tap(8) && page === 'map' && last === 'map') ||
      (tap(9) && page === 'pause' && last === 'pause')
    ) {
      back()
      return
    }
    const node = pick(ui)
    if (!node) return
    document.documentElement.classList.add('pad')
    if (tap(0)) {
      if (node instanceof HTMLSelectElement && node.hasAttribute('data-pad-confirm')) {
        node.dispatchEvent(new Event('change', { bubbles: true }))
        return
      }
      if (!adjust(node, 1)) {
        if (node.matches('input[type="text"],input:not([type])')) focus(node)
        else if (!node.matches('input[type="color"]')) node.click()
      }
      if (mode() === page) {
        const next = replacement(ui, node)
        if (next && !next.matches(':disabled')) focus(next)
      }
    } else if (direction && (held !== direction || now >= repeat)) {
      repeat = now + (held === direction ? 135 : 345)
      held = direction
      if ((direction === 'left' || direction === 'right') && adjust(node, direction === 'left' ? -1 : 1))
        focus(node)
      else focus(move(ui, node, direction) ?? node)
    }
  }
  const wake = () => {
    poll = 0
  }
  window.addEventListener('gamepadconnected', wake)
  const hide = () => document.documentElement.classList.remove('pad')
  window.addEventListener('pointerdown', hide)
  handle = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(handle)
    window.removeEventListener('pointerdown', hide)
    window.removeEventListener('gamepadconnected', wake)
  }
}
