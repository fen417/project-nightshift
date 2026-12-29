import { isLumenRoad, lumenBlocks } from '../../shared/lumen'
import { lumenParcels } from '../../shared/lumenParcels'
import { clamp, ground, northRoadStart, offset, random, roads, ring, type Pose, type Road } from '../../shared/roads'
import { roadCouldBeCloser } from '../../shared/roadBounds'
import { boundaries, districtFor } from '../../shared/territories'
import { events, kinds } from '../../shared/race'
import { forestColor } from './raceOptions'
import { closest, directions } from '../../shared/roadGraph'
import type { Roam } from '../world/roam'
import { drawPatrol } from './pursuit'
import { drawStreets } from './mapStreets'
import { pin, places, tint, type Place } from '../world/venues'
import { capturedColor, crewColors, ownerColor, seals } from './career'

const midX = 100,
  midZ = -126,
  south = -1920,
  north = 3480,
  tilt = 0.91
export function overview(forest = false) {
  return forest ? { x: 60, z: 2240, zoom: 1.2 } : { x: midX, z: midZ, zoom: 1 }
}
export type MapView = ReturnType<typeof overview>
export const forestView = (view: MapView) => view.z > 1200
const labels = [
  [-850, 170],
  [190, 810],
  [1300, 120],
  [30, -961],
]
// Real world-space anchors. Show labels only when there is room between
// pins and district controls. A click here still drops a normal GPS pin.
const landmarks: [number, number, string][] = [
  [60, 3245, 'Северный бор'],
  ...places
    .filter((p) => p.kind === 'landmark' && p.ri >= northRoadStart)
    .map((p): [number, number, string] => [p.point.x, p.point.z, p.label]),
  [-1210, 137, 'Пирс «Мираж»'],
  [-1109, 1080, 'Маяк'],
  [155, 1272, 'Радиогора'],
  [1038, 1432, 'Ветропарк'],
  [1462, 107, 'Вектор'],
  [1004, -918, 'Градирни'],
  [230, -1319, 'Коксохим'],
  [-912, -952, 'Карьер'],
  [-1132, -1328, 'Деловой центр Люмен'],
  [-927, -1613, 'Театральная площадь'],
  [-1381, -1716, 'Южные сады'],
]
// Contours at 10 m intervals, sampled from the same heights as the road.
// Intersect each triangle with a level, keeping only crossings of that level.
function forestRelief() {
  const path = new Path2D()
  const point = (x: number, z: number) => ({ x, z, h: ground(x, z) })
  type Vertex = ReturnType<typeof point>
  function triangle(a: Vertex, b: Vertex, c: Vertex) {
    const first = Math.ceil(Math.min(a.h, b.h, c.h) / 10) * 10
    for (let h = first; h < Math.max(a.h, b.h, c.h); h += 10) {
      let start = true
      const edge = (p: Vertex, q: Vertex) => {
        if ((p.h > h) === (q.h > h)) return
        const t = (h - p.h) / (q.h - p.h)
        const x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t
        if (start) path.moveTo(x, z)
        else path.lineTo(x, z)
        start = false
      }
      edge(a, b)
      edge(b, c)
      edge(c, a)
    }
  }
  for (let x = -1344; x < 1472; x += 32) {
    let a = point(x, 1472), b = point(x + 32, 1472)
    for (let z = 1504; z <= north; z += 32) {
      const c = point(x + 32, z), d = point(x, z)
      triangle(a, b, c)
      triangle(a, c, d)
      a = d
      b = c
    }
  }
  return path
}
const poly = (points: number[][]) => {
  const p = new Path2D()
  for (const [x, z] of points) p.lineTo(x, z)
  p.closePath()
  return p
}
const path = (road: Road, start = 0, length = road.length) => {
  const p = new Path2D()
  if (start === 0 && length === road.length) for (const v of road.samples) p.lineTo(v.x, v.z)
  else
    for (let j = 0; j <= Math.ceil(length / 5); j++) {
      const v = road.at(start + Math.min(length, j * 5))
      p.lineTo(v.x, v.z)
    }
  return p
}
// Trace the lots beside real streets. The same geometry is reused when
// zooming and when selecting a different event.
function geometry() {
  const plots = new Path2D(),
    water = new Path2D()
  const pick = random(907)
  // Lumen uses its real footprints: both open civic squares should read as
  // open space, not two rows of procedural houses in the atlas. No nearest-
  // street searches are needed on the additional ten kilometres of frontage.
  for (const lot of lumenParcels(lumenBlocks)) {
    const w=lot.width/2
    const corners=[[-w,0],[w,0],[w,lot.depth],[-w,lot.depth]]
    for(const [i,[u,v]] of corners.entries()){
      const p=offset(lot.front,u,v)
      if(i===0) plots.moveTo(p.x,p.z)
      else plots.lineTo(p.x,p.z)
    }
    plots.closePath()
  }
  for(const b of lumenBlocks) {
    const cx=(b.x0+b.x1)/2, cz=(b.z0+b.z1)/2
    if(b.row===5 && b.col===3) plots.rect(cx-28.5,cz-11.25,57,26.25)
    if(b.row===6 && b.col===0) plots.rect(cx+(b.x1-b.x0)*0.09-3.55,cz-(b.z1-b.z0)*0.29-2.8,7.1,5.6)
  }
  for (const [ri,road] of roads.entries()) {
    if (isLumenRoad(ri) || ri >= northRoadStart) continue
    for (const side of [-1, 1])
      for (let i = 12; i < road.length; i += 16) {
        const p = road.at(i, (road.halfWidth + 13) * side)
        if (roads.some((r, i) => r !== road && roadCouldBeCloser(i, p, 18) && r.nearest(p).d < 18)) continue
        for (let k = 0; k < 2; k++) {
          if (pick() < 0.16) continue
          const w = 3 + pick() * 3.8,
            h = 3 + pick() * 7
          const base = offset(p, k * 16 * side)
          for (const [x, z] of [
            [-h, -w],
            [h, -w],
            [h, w],
            [-h, w],
          ]) {
            const q = offset(base, x, z)
            if (x === -h && z === -w) plots.moveTo(q.x, q.z)
            else plots.lineTo(q.x, q.z)
          }
          plots.closePath()
        }
      }
  }
  water.rect(-2600, -542, 1450, 1280)
  water.rect(112, -418, 97, 208)
  return { plots, water, relief: forestRelief(), contours: boundaries.map(poly), seals: seals.map((d) => new Path2D(d)) }
}
let art: ReturnType<typeof geometry> | undefined
type Point = { x: number; y: number }
const gap = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)

export function drawTerritories(
  r: Roam,
  c: Pose,
  dest: Place,
  select: (p: Place) => void,
  view: MapView,
  captured?: number,
  selectRegion?: (north: boolean) => void,
) {
  const chart = document.querySelector<HTMLElement>('.street-chart')!
  const canvas = chart.querySelector('canvas')!
  const g = canvas.getContext('2d')!
  const data = (art ??= geometry())
  const pins = Array.from(chart.querySelectorAll<HTMLButtonElement>('[data-place]')).map((el) => ({
    el,
    p: places[Number(el.dataset.place)] ?? dest,
  }))
  const crewLabels = Array.from(chart.querySelectorAll<HTMLButtonElement>('.district-name'))
  const compass = chart.querySelector<HTMLButtonElement>('.compass')!
  // Street labels are alternate shortcuts. Never cover a junction marker
  // or a map control just to make room for one.
  const chrome = Array.from(
    chart.querySelectorAll<HTMLElement>('.compass, .atlas-key, .chart-zoom, .race-filter'),
  )
  type Box = Point & { w: number; h: number }
  let occupiedUI: Box[] = []
  let pinWidth = 0
  let widths: number[] = []
  const capture =
    captured !== undefined &&
    r.career.controls(captured) &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? captured
      : undefined
  let outline: SVGPolygonElement | null = null
  if (capture !== undefined) {
    const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    overlay.classList.add('claim-sweep')
    overlay.setAttribute('aria-hidden', 'true')
    overlay.style.setProperty('--previous-team', crewColors[capture])
    outline = document.createElementNS(overlay.namespaceURI!, 'polygon') as SVGPolygonElement
    outline.setAttribute('pathLength', '100')
    overlay.append(outline)
    overlay.addEventListener(
      'animationend',
      () => {
        overlay.remove()
        outline = null
      },
      { once: true },
    )
    canvas.after(overlay)
  }
  const plan = directions(closest(c, r.road), dest)
  const current = dest.kind === 'race' ? events[dest.id] : undefined
  const selected = current ? path(current.route ?? ring, current.start, current.length) : undefined
  const gps = path(plan.path)
  const color = current?.north ? forestColor : current ? ownerColor(r.career, current.area) : tint[dest.kind]
  let w = 0,
    h = 0,
    scale = 0,
    minZoom = 1
  const toScreen = (p: { x: number; z: number }) => ({
    x: (p.x - view.x) * scale + w / 2,
    y: (view.z - p.z) * scale * tilt + h / 2,
  })
  const toWorld = (p: Point) => ({
    x: (p.x - w / 2) / scale + view.x,
    z: view.z - (p.y - h / 2) / scale / tilt,
    yaw: 0,
  })
  const render = () => {
    if (!w || !h) return
    const dpr = canvas.width / w
    // Keep the original city at 100%. The new minimum fits the whole region.
    const base = Math.min(w / 3410, h / (3600 * tilt))
    minZoom = Math.min(1, h / ((north - south) * tilt) / base)
    view.zoom = Math.max(minZoom, view.zoom)
    scale = base * view.zoom
    const limitX = Math.max(0, 1740 - (w / scale) * 0.45),
      centerZ = (south + north) / 2,
      limitZ = Math.max(0, (north - south) / 2 - (h / (scale * tilt)) * 0.45)
    view.x = clamp(view.x, midX - limitX, midX + limitX)
    view.z = clamp(view.z, centerZ - limitZ, centerZ + limitZ)
    const inForest = forestView(view)
    if (compass.classList.contains('to-city') !== inForest) {
      compass.classList.toggle('to-city', inForest)
      compass.querySelector('span')!.textContent = inForest ? 'В город' : 'Северный бор'
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    g.lineJoin = 'round'
    g.lineCap = 'round'
    g.save()
    g.translate(w / 2, h / 2)
    g.scale(scale, -scale * tilt)
    g.translate(-view.x, -view.z)
    const stroke = (p: Path2D, ink: string, size: number) => {
      g.strokeStyle = ink
      g.lineWidth = size
      g.stroke(p)
    }
    const grid = new Path2D()
    for (let n = -30; n <= 44; n++) {
      grid.moveTo(n * 80, -2000)
      grid.lineTo(n * 80, 3520)
      grid.moveTo(-2400, n * 80)
      grid.lineTo(2400, n * 80)
    }
    stroke(grid, '#82ccdf11', 0.8 / scale)
    // Layer small steps under each edge to give the districts a relief.
    for (const dy of [26, 16, 7]) {
      g.save()
      g.translate(0, -dy)
      for (const [i, p] of data.contours.entries()) {
        g.fillStyle = ownerColor(r.career, i) + (dy === 26 ? '20' : '1a')
        g.fill(p)
        stroke(p, '#000b14a0', 1.6 / scale)
      }
      g.restore()
    }
    for (const [i, p] of data.contours.entries()) {
      const active = current?.area === i && !current.north
      const ink = ownerColor(r.career, i)
      g.fillStyle = '#0c111b'
      g.fill(p)
      const [x, z] = labels[i]
      const gradient = g.createRadialGradient(x, z, 8, x, z, 1180)
      gradient.addColorStop(0, ink + (active ? '8a' : '5c'))
      gradient.addColorStop(0.7, ink + (active ? '48' : '2b'))
      gradient.addColorStop(1, ink + '19')
      g.fillStyle = gradient
      g.fill(p)
      g.save()
      g.clip(p)
      if (i === 1) {
        const forest = g.createLinearGradient(0, 1400, 0, 3100)
        forest.addColorStop(0, '#123e3700')
        forest.addColorStop(0.4, '#163b35c9')
        forest.addColorStop(1, '#0e2a36cf')
        g.fillStyle = forest
        g.fill(p)
        stroke(data.relief, '#73d6b745', 0.9 / scale)
      }
      g.fillStyle = ink + '45'
      g.fill(data.plots)
      g.fillStyle = '#070e18a9'
      g.translate(0, -3)
      g.fill(data.plots)
      if (!r.career.areaOpen(i)) {
        const hatch = new Path2D()
        for (let k = -210; k <= 150; k++) {
          hatch.moveTo(k * 24 - 1920, -1920)
          hatch.lineTo(k * 24 + north, north)
        }
        stroke(hatch, '#05091736', 6)
      }
      g.restore()
      stroke(p, '#020912', 5 / scale)
      stroke(p, ink + (active ? 'ff' : 'ad'), (active ? 2.2 : 1.18) / scale)
      g.save()
      g.translate(x, z + 25)
      g.scale(2.75, -2.75)
      g.translate(-32, -26)
      g.fillStyle = ink + '40'
      g.fill(data.seals[r.career.controls(i) ? 4 : i], 'evenodd')
      g.restore()
    }
    g.fillStyle = '#091524'
    g.fill(data.water)
    stroke(data.water, '#60c7db4a', 2)
    g.setLineDash([15, 8])
    for (let i = -3; i < 4; i++) {
      const waterline = new Path2D()
      waterline.moveTo(-1200 + i * 9, -520)
      waterline.quadraticCurveTo(-1320 + i * 9, 138, -1204 + i * 12, 710)
      stroke(waterline, '#83cdc735', 1.18 / scale)
    }
    g.setLineDash([])
    drawStreets(g, scale)
    if (selected && current) {
      g.shadowColor = color
      g.shadowBlur = 10 * dpr
      stroke(selected, color, 6.1 / scale)
      g.shadowBlur = 0
      stroke(selected, '#fff8dd', 1.49 / scale)
      const route = current.route ?? ring
      const span = Math.min(current.length, route.length)
      const spacing = Math.max(170, 92 / scale)
      for (let j = spacing * 0.55; j < span - spacing * 0.14; j += spacing) {
        const p = route.at(current.start + j)
        g.save()
        g.translate(p.x, p.z)
        g.rotate(-p.yaw)
        g.scale(1 / scale, 1 / scale)
        const arrow = poly([
          [0, 7],
          [5.5, -5],
          [0, -2],
          [-5.5, -5],
        ])
        g.fillStyle = '#fff3df'
        stroke(arrow, '#071222', 1.99)
        g.fill(arrow)
        g.restore()
      }
      const finish = route.at(current.start + current.length)
      g.beginPath()
      g.arc(finish.x, finish.z, 5 / scale, 0, Math.PI * 2)
      g.fillStyle = '#fff'
      g.fill()
      g.strokeStyle = '#10121b'
      g.lineWidth = 2 / scale
      g.stroke()
    }
    if (r.available(dest) && plan.path.length > 7) {
      stroke(gps, '#051822', 5.7 / scale)
      g.setLineDash([6 / scale, 5 / scale])
      stroke(gps, capturedColor, 2.9 / scale)
      g.setLineDash([])
    }
    if (r.pursuit) drawPatrol(g, r.pursuit, scale, true)
    g.restore()
    if (outline && capture !== undefined) {
      outline.setAttribute(
        'points',
        boundaries[capture]
          .map(([x, z]) => {
            const at = toScreen({ x, z })
            return at.x + ',' + at.y
          })
          .join(' '),
      )
    }
    const player = toScreen(c)
    const taken = occupiedUI.slice()
    const intersects = (q: Point, rx: number, ry: number) =>
      taken.some((item) => Math.abs(item.x - q.x) < item.w + rx && Math.abs(item.y - q.y) < item.h + ry)
    const occupied = [player]
    const meetings: { pin: Point; place: Place }[] = []
    // Adjacent starts (notably the two in the centre) keep their real
    // anchor. Offset only the buttons and connect them to the anchor.
    for (const { el, p } of pins) {
      const truePos = toScreen(p.point)
      // Keep the two regional race lists separate until the player zooms
      // out to the combined map. This frees space at the two entrances.
      const outside = p.kind === 'race' && view.zoom >= 1 && !!events[p.id].north !== inForest
      // At high zoom don't pull off-screen pins back onto the visible road.
      el.hidden = outside || truePos.x < -8 || truePos.x > w + 8 || truePos.y < -8 || truePos.y > h + 8
      if (el.hidden) continue
      let at = truePos
      const d = pinWidth + 6
      const fits = (q: Point) =>
        q.x >= d * 0.54 &&
        q.x <= w - d * 0.54 &&
        q.y >= d * 0.54 &&
        q.y <= h - d * 0.54 &&
        !intersects(q, d * 0.54, d * 0.54) &&
        occupied.every((o) => gap(q, o) >= d)
      if (!fits(at)) {
        const phase = ((p.id % 8) * Math.PI) / 4
        for (let k = 0; k < 230; k++) {
          const a = phase + 2.399963 * k
          const dist = d * (0.56 * Math.sqrt(k + 1))
          const q = { x: truePos.x + dist * Math.cos(a), y: truePos.y + dist * Math.sin(a) }
          if (!fits(q)) continue
          at = q
          break
        }
        g.beginPath()
        g.moveTo(truePos.x, truePos.y)
        g.lineTo(at.x, at.y)
        g.strokeStyle = '#f8fbffd4'
        g.lineWidth = 1.3
        g.stroke()
      }
      el.style.left = at.x + 'px'
      el.style.top = at.y + 'px'
      occupied.push(at)
      if (inForest && p.kind === 'race' && events[p.id].north) {
        if (p === dest) meetings.unshift({ pin: at, place: p })
        else meetings.push({ pin: at, place: p })
      }
    }
    for (const [i, el] of crewLabels.entries()) {
      const [x, z] = labels[i]
      const center = toScreen({ x, z })
      const width = widths[i] / 2
      const edge = width + 4
      // Search outwards from the seal, preferring small vertical shifts.
      // Keep the label inside its own polygon even on the tall phone chart.
      let at: Point | undefined
      const limit = Math.min(7, Math.floor((460 * scale) / 19))
      for (let n = 0; n <= limit && !at; n++) {
        for (let j = 0; j < (n === 0 ? 1 : 12); j++) {
          const a = (Math.PI * (3 + j)) / 6
          const q = { x: center.x + Math.cos(a) * n * 19, y: center.y + Math.sin(a) * n * 19 }
          if (
            q.x < edge ||
            q.x > w - edge ||
            q.y < 15 ||
            q.y > h - 15 ||
            intersects(q, edge, 14) ||
            occupied.some(
              (o) =>
                Math.abs(o.x - q.x) < width + pinWidth * 0.68 && Math.abs(o.y - q.y) < 11 + pinWidth * 0.6,
            )
          )
            continue
          if (
            districtFor(toWorld(q)) === i &&
            [-1, 1].every((s) => districtFor(toWorld({ x: q.x + width * 0.68 * s, y: q.y })) === i)
          ) {
            at = q
            break
          }
        }
      }
      el.style.visibility = at ? 'visible' : 'hidden'
      if (at) {
        el.style.left = at.x + 'px'
        el.style.top = at.y + 'px'
        taken.push({ ...at, w: edge, h: 13 })
      }
    }
    if (view.zoom >= 1.55 || inForest) {
      g.save()
      g.font = '600 11px "Exo 2 Variable", sans-serif'
      g.textBaseline = 'middle'
      g.textAlign = 'center'
      // Give the selected race priority. At phone sizes skip the secondary
      // labels if they would overlap another marker, the route key or the UI.
      for (const { pin, place } of meetings) {
        const active = place === dest
        const label = (active ? place.label : kinds[events[place.id].kind]).toUpperCase()
        const width = Math.ceil(g.measureText(label).width / 2) + 6
        const pad = pinWidth * 0.7 + 4
        for (const q of [
          { x: pin.x, y: pin.y + pad + 9 }, { x: pin.x, y: pin.y - pad - 9 },
          { x: pin.x + pad + width, y: pin.y }, { x: pin.x - pad - width, y: pin.y },
        ]) {
          if (q.x < width || q.x > w - width || q.y < 10 || q.y > h - 10 || intersects(q, width, 10)) continue
          if (occupied.some(o => Math.abs(o.x - q.x) < width + pinWidth * 0.58 &&
              Math.abs(o.y - q.y) < 10 + pinWidth * 0.65)) continue
          g.fillStyle = active ? forestColor : '#08141fe8'
          g.fillRect(q.x - width, q.y - 9, width * 2, 18)
          g.fillStyle = active ? '#061712' : '#d5efe8'
          g.fillText(label, q.x, q.y + 1)
          taken.push({ ...q, w: width, h: 10 })
          break
        }
      }
      for (const [x, z, name] of landmarks) {
        if (view.zoom < 1.55 && z < 1530) continue
        const q = toScreen({ x, z }),
          width = g.measureText(name.toUpperCase()).width * 0.5 + 8
        if (
          q.x < width + 2 ||
          q.x > w - width - 2 ||
          q.y < 15 ||
          q.y > h - 25 ||
          intersects(q, width, 17) ||
          occupied.some(
            (o) =>
              Math.abs(o.x - q.x) < width + pinWidth * 0.57 && Math.abs(o.y - q.y) < 18 + pinWidth * 0.58,
          )
        )
          continue
        g.fillStyle = '#08141fe0'
        g.fillRect(q.x - width, q.y - 8, width * 2, 17)
        g.fillStyle = '#cae7f5'
        g.fillText(name.toUpperCase(), q.x, q.y + 1)
        g.fillRect(q.x - 2, q.y - 14, 4, 4)
        taken.push({ ...q, w: width, h: 13 })
      }
      g.restore()
    }
    g.save()
    g.translate(player.x, player.y)
    g.rotate(c.yaw)
    const arrow = poly([
      [0, -12],
      [8, 8],
      [0, 5],
      [-8, 8],
    ])
    stroke(arrow, '#030915', 4)
    g.fillStyle = '#fff'
    g.fill(arrow)
    g.restore()
    chart.querySelector<HTMLElement>('[data-ratio]')!.textContent = Math.round(view.zoom * 100) + '%'
  }
  const resize = () => {
    w = canvas.clientWidth
    h = canvas.clientHeight
    occupiedUI = chrome
      .filter((e) => e.offsetWidth > 0)
      .map((el) => ({
        x: el.offsetLeft + el.offsetWidth / 2,
        y: el.offsetTop + el.offsetHeight / 2,
        w: el.offsetWidth / 2,
        h: el.offsetHeight / 2,
      }))
    pinWidth = Math.max(24, ...pins.map(({ el }) => el.offsetWidth))
    widths = crewLabels.map((el) => el.offsetWidth)
    const d = Math.min(2, devicePixelRatio || 1)
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
    render()
  }
  const observer = new ResizeObserver(resize)
  resize()
  observer.observe(canvas)
  observer.observe(compass)
  crewLabels.forEach((el) => observer.observe(el))
  const zoom = (amount: number, p: Point = { x: w / 2, y: h / 2 }) => {
    if (!scale) return
    const pos = toWorld(p)
    const next = clamp(view.zoom * amount, minZoom, 8)
    view.x = pos.x + ((view.x - pos.x) * view.zoom) / next
    view.z = pos.z + ((view.z - pos.z) * view.zoom) / next
    view.zoom = next
    if (next === minZoom) {
      view.x = midX
      view.z = (south + north) / 2
    }
    render()
  }
  const local = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(-e.deltaY * 0.0019), local(e))
  }
  const points = new Map<number, Point>()
  let anchor: Point | undefined
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return
    const p = local(e)
    canvas.setPointerCapture(e.pointerId)
    points.set(e.pointerId, p)
    anchor = points.size === 1 ? p : undefined
  }
  canvas.onpointermove = (e) => {
    const prev = points.get(e.pointerId)
    if (!prev || !scale) return
    const p = local(e),
      other = Array.from(points.entries()).find((q) => q[0] !== e.pointerId)?.[1]
    points.set(e.pointerId, p)
    if (anchor && gap(anchor, p) < 5) return
    anchor = undefined
    if (other) {
      zoom(gap(p, other) / Math.max(1, gap(prev, other)), other)
    } else {
      view.x -= (p.x - prev.x) / scale
      view.z += (p.y - prev.y) / (scale * tilt)
      render()
    }
  }
  canvas.onpointerup = (e) => {
    if (!points.delete(e.pointerId)) return
    if (anchor && !r.delivery && scale && gap(anchor, local(e)) < 5) select(pin(toWorld(local(e))))
    anchor = undefined
  }
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
    points.delete(e.pointerId)
    anchor = undefined
  }
  const controls = chart.querySelectorAll<HTMLButtonElement>('[data-scale]')
  for (const b of controls)
    b.onclick = () => {
      if (b.dataset.scale === 'start') Object.assign(view, { zoom: 4.2, x: dest.point.x, z: dest.point.z })
      else if (b.dataset.scale === 'forest') {
        const north = !forestView(view)
        if (!r.delivery && selectRegion && (current || dest.kind === 'landmark')) return selectRegion(north)
        Object.assign(view, overview(north))
      } else if (b.dataset.scale === 'reset') Object.assign(view, overview(!!current?.north))
      else return zoom(Number(b.dataset.scale))
      render()
    }
  return () => observer.disconnect()
}
