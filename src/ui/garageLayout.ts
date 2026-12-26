import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { View } from '../rendering/view'
import { highRoof, models, wheelRadius, type Build } from '../../shared/catalog'
import profiles from '../../shared/bodyProfiles.json'

let layout: ResizeObserver | undefined
// The same local coordinates as the exported shells, before the model's
// wheelbase / width scale. Mirror side anchors towards the camera on orbit.
export function mountGarage(root: HTMLElement, view: View, b: Build) {
  layout?.disconnect()
  view.garageOverlay = undefined
  const windowBox = root.querySelector<HTMLElement>('.bench-view')
  if (!windowBox) {
    layout = undefined
    return
  }
  const pins = Array.from(root.querySelectorAll<HTMLElement>('[data-pin]'))
  const shape = models[b.id].shape,
    p = profiles[shape]
  const projection = new Matrix(),
    screen = new Vector3()
  let top = 0,
    bottom = 0,
    width = 0,
    height = 0
  const size = () => {
    if (!windowBox.isConnected) return
    const r = windowBox.getBoundingClientRect()
    top = r.top
    bottom = r.bottom
    width = innerWidth
    height = innerHeight
    view.frameGarage(top, r.height)
  }
  layout = new ResizeObserver(() => {
    size()
    centerChoice(root)
  })
  layout.observe(windowBox)
  size()
  if (!pins.length) return
  const points = pins.map((el) => ({ el, key: el.dataset.pin!, x: -100, y: -100 }))
  view.garageOverlay = () => {
    if (!windowBox.isConnected || !view.vehicles.length) return
    const car = view.vehicles[0],
      side = Math.sin(view.orbit) > 0 ? -1 : 1
    const front = Math.cos(view.orbit) < 0,
      edge = Math.abs(Math.sin(view.orbit))
    car.frame.getWorldMatrix().multiplyToRef(view.camera.getTransformationMatrix(), projection)
    for (let n = 0; n < points.length; n++) {
      const point = points[n],
        { el, key } = point
      const wheel = key === 'wheels',
        wing = key === 'wing',
        body = key === 'body'
      if (wheel) screen.set(side * 0.94, wheelRadius(shape) + b.height * 0.027, front ? 1.34 : -1.34)
      else if (wing)
        screen.set(
          side * 0.44,
          (highRoof(shape) ? p.height : p.boot) + (b.wing ? 0.12 : 0),
          highRoof(shape) ? p.sail : -p.rear_end + 0.21,
        )
      else if (body) screen.set(side * 0.45, p.clearance + 0.25, p.front_end - 0.04)
      else if (edge < 0.42)
        screen.set(0, front ? p.nose + 0.04 : p.boot, front ? p.front_end - 0.45 : -p.rear_end + 0.12)
      else screen.set(side * 0.91, p.belt - 0.11, 0)
      Vector3.TransformCoordinatesToRef(screen, projection, screen)
      const x = Math.round((screen.x + 1) * width * 0.5)
      const y = Math.round((1 - screen.y) * height * 0.5)
      let hide =
        !!view.inspection ||
        x < 27 ||
        x > width - 54 ||
        y < top + 18 ||
        y > bottom - 17 ||
        (wing && front && edge < 0.6) ||
        (body && !front && edge < 0.72) ||
        (wheel && edge < 0.32)
      for (let j = 0; j < n && !hide; j++) {
        const other = points[j]
        if (!other.el.hidden && Math.abs(other.x - x) < 62 && Math.abs(other.y - y) < 64) hide = true
      }
      if (el.hidden !== hide) el.hidden = hide
      if (hide || (point.x === x && point.y === y)) continue
      point.x = x
      point.y = y
      el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`
      el.classList.toggle(
        'compact',
        (wheel || body ? bottom - y < 95 : y - top < 95) ||
          width < 850 ||
          (x < width * 0.2 && y - top < 170) ||
          x > width - 115,
      )
    }
  }
}

export function centerChoice(root: HTMLElement) {
  for (const rail of root.querySelectorAll<HTMLElement>('.tune-track,.garage-subnav,.garage-style-nav')) {
    const current = rail.querySelector<HTMLElement>('.chosen:not([hidden])')
    if (!current) continue
    const offset = current.getBoundingClientRect().left - rail.getBoundingClientRect().left
    const count = Number(getComputedStyle(rail).getPropertyValue('--count'))
    // A centred selection in an even-sized row clips both end cards.
    // Snap the leading card to the padding instead, including filtered lists.
    if (rail.matches('.tune-track') && count > 0) {
      const cards = Array.from(rail.querySelectorAll<HTMLElement>('button:not([hidden])'))
      const first = cards[Math.max(0, cards.indexOf(current) - Math.floor((count - 1) / 2))]
      rail.scrollLeft = first.offsetLeft - cards[0].offsetLeft
    } else rail.scrollLeft += offset + (current.offsetWidth - rail.clientWidth) / 2
  }
}

export function garageStep(root: HTMLElement, direction: number, section = false) {
  const selector = section ? '.garage-style-nav' : '.tune-track'
  const rail = root.querySelector(selector)
  if (!rail) return
  const choices = Array.from(rail.querySelectorAll<HTMLButtonElement>('button:enabled:not([hidden])'))
  if (!choices.length) return
  const at = choices.findIndex((el) => el.classList.contains('chosen'))
  const next =
    at < 0 ? (direction > 0 ? 0 : choices.length - 1) : (at + direction + choices.length) % choices.length
  return choices[next].dataset.act
}
