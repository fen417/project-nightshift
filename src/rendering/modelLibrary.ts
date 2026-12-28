import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import { exteriorPanels, packExterior, type ExteriorBuffers } from './exteriorData'
import { prepareTraffic } from './vehiclePreparation'
import { studioParts } from './studioTrim'
import { wrapExterior } from './printUV'
import { slidingRanges, type KaddyDoors } from './kaddyDoors'
import { neonParts } from './neonKit'
import { bodyTuningParts, bodyBaseSelection } from './bodyTuning'
import { RGB } from './geometry'
import { hasFittedPanels, refinedVehicleAsset } from './refinedVehicleAsset'
import { raceMesh } from './raceMesh'
import { decodeShell, type VehicleAsset } from './glb'
import { models, type Build } from '../../shared/catalog'
const urls = import.meta.glob<string>('../../assets/models/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
})
const cache = new Map<string, Promise<VehicleAsset>>()
export function loadAsset(id: number) {
  const shape = models[id].shape
  if (!cache.has(shape)) {
    const p = fetch(urls['../../assets/models/' + shape + '.glb']).then(async (response) => {
      if (!response.ok) throw Error('Missing ' + shape + ' GLB')
      return decodeShell(await response.arrayBuffer(), shape)
    })
    cache.set(shape, p)
    p.catch(() => cache.delete(shape))
  }
  return cache.get(shape)!
}

function materials(b: Build): Record<string, [number, number]> {
  const paint = RGB(b.paint),
    accent = RGB(b.accent)
  return {
    paint: [paint, 1],
    plate: [0xffffff, 21],
    frontplate: [0xffffff, 26],
    sticker: [0xffffff, 22],
    hood: [b.hood === 1 || b.hood === 2 ? accent : paint, 1],
    roof: [b.roof ? accent : paint, 1],
    accent: [accent, 1],
    tint: [[0x1c334a, 0x071121, 0x020509][b.tint], 2],
    mirror: [0xafbbcb, 8],
    wingglass: [0x9aadbb, 27],
    opticglass: [0xc5e0ff, 2.25],
    lamp: [0xa3dfff, 3],
    tail: [0xff0912, 4],
    reverse: [0xc6ddff, 5],
    turnL: [0xff7906, 6],
    turnR: [0xff7906, 7],
    lens: [0x600514, 0],
    opal: [0xccdeef, 24],
    ruby: [0xb60d19, 25],
    amber: [0xff811b, 25],
    metal: [0x596471, 13],
    bright: [0xe6e8e6, 13],
    lattice: [0x606572, 13],
    seam: [0x060912, 0],
    black: [0x060912, 0],
    carbon: [0x151c26, 14],
    rubber: [0x111721, 0],
    vent: [0x151b2b, models[b.id].shape === 'sport' ? 15.25 : 15],
  }
}

function selection(b: Build) {
  const palette = materials(b)
  const shape = models[b.id].shape
  // Each fitted part, including the optional bolt-on packages, is
  // constructed at export against the same dies as the stock apertures.
  const fitted = hasFittedPanels(shape)
  const option = (key: Parameters<typeof bodyBaseSelection>[0]) =>
    key + (fitted ? b[key] : bodyBaseSelection(key, b[key]))
  const enabled = new Set([
    '',
    b.sticker ? 'decal' : '',
    option('wing'),
    option('hood'),
    option('body'),
    option('front'),
    option('rear'),
    option('skirts'),
    fitted ? 'aero' + (b.aero ?? 0) : '',
    fitted && b.vinyl === 3 ? 'bands' + (b.hood === 7 ? 3 : b.hood === 3 || b.hood === 5 ? b.hood : 0) : '',
    b.vinyl === 3 ? 'stripe' : b.vinyl === 1 || b.vinyl === 2 ? 'vinyl' : '',
  ])
  if (shape === 'kaddy') {
    enabled.add('slide')
    if (enabled.has('vinyl')) enabled.add('slideVinyl')
    if (enabled.has('stripe')) enabled.add('slideStripe')
  }
  return { b, palette, shape, enabled, fitted }
}

function upload(buffers: ExteriorBuffers, scene: Scene, mat: Material, windows: boolean, target?: Mesh) {
  const data = new VertexData()
  Object.assign(data, buffers)
  const m = target ?? new Mesh(windows ? 'glazing' : 'coachwork', scene)
  data.applyToMesh(m)
  if (!target) m.material = mat
  m.isPickable = m.hasVertexAlpha = false
  return m
}

// Build the editor's cutout from the same selected panels as the live car.
// The result is CPU-only and can be discarded when leaving the workshop.
export async function printGuide(b: Build) {
  const layout = selection(b)
  const asset = await loadAsset(b.id)
  const parts = [false, true].flatMap((glass) => exteriorPanels(asset, glass, true, layout))
  return wrapExterior(packExterior(parts, layout.shape), b.id)
}

// Stream the stock GLB path only. A kit requiring procedural additions must
// always keep the full studio/body/neon pipeline, including on police cars.
export async function trafficExterior(
  b: Build,
  scene: Scene,
  mat: Material,
  grade: number,
  current: () => boolean,
  reload: () => void,
) {
  if (
    b.neon ||
    b.aero ||
    b.graphics?.length ||
    b.layers?.length ||
    b.vinyl >= 4 ||
    b.hood >= 3 ||
    b.wing >= 3 ||
    b.front >= 3 ||
    b.rear >= 3 ||
    b.skirts >= 3 ||
    b.body >= 2
  )
    return
  const layout = selection(b)
  const url = new URL(urls['../../assets/models/' + layout.shape + '.glb'], document.baseURI).href
  const high = grade >= 2
  const result = await prepareTraffic(scene, url, layout, high)
  if (!result || !current()) return
  return {
    body: upload(result.body, scene, mat, false),
    glass: upload(result.glass, scene, mat, true),
    setGrade(value: number) {
      if (!layout.fitted && value >= 2 !== high) reload()
    },
  }
}

// Batch the selected parts by visibility, keeping the glass independent for cockpit mode.
export function buildExterior(
  asset: VehicleAsset,
  b: Build,
  scene: Scene,
  mat: Material,
  grade: number,
  compactOpponent = false,
  translucent = true,
  doors?: KaddyDoors,
) {
  const layout = selection(b)
  const { shape, fitted } = layout
  let high = grade >= 2
  const source = (hi: boolean) => (hi ? refinedVehicleAsset(asset, shape) : asset)
  function group(windows: boolean, partsSource: VehicleAsset, target?: Mesh) {
    const original = exteriorPanels(partsSource, windows, translucent, layout)
    const parts = original.map((p) =>
      compactOpponent
        ? { ...p, ...raceMesh(p, partsSource !== asset), kind: p.kind, color: p.color, name: p.name }
        : p,
    )
    if (!windows && (b.aero || b.layers?.length || b.vinyl >= 4)) {
      const paint = original.filter(
        (p) => (p.kind === 1 || p.name === 'hood7__hood') && /(^|__)(paint|hood|roof|accent)$/.test(p.name),
      )
      if (doors) {
        // Clip older projected films at the actual moving panel boundary.
        parts.push(...studioParts(paint.filter(p => !p.name.startsWith('slide')), b))
        for (const p of studioParts(paint.filter(p => p.name.startsWith('slide')), b))
          parts.push({ ...p, name: 'slide-' + p.name })
      } else parts.push(...studioParts(paint, b))
    }
    if (!windows) {
      if (!fitted) parts.push(...bodyTuningParts(b, partsSource, partsSource !== asset))
      parts.push(...neonParts(b))
    }
    const packed = packExterior(parts, shape)
    const copies = doors ? [] as number[] : undefined
    const data = b.graphics?.length ? wrapExterior(packed, b.id, copies) : packed
    const mesh = upload(data, scene, mat, windows, target)
    if (doors) doors.bind(mesh, slidingRanges(parts, copies!))
    return mesh
  }
  const first = source(high),
    body = group(false, first),
    glass = group(true, first)
  // Change GPU geometry in place: dashboards, cockpit glass, shadows, and mirror
  // render lists keep the same meshes and material bindings through a garage edit.
  return {
    body,
    glass,
    setGrade(value: number) {
      const next = value >= 2
      if (next === high || fitted) return
      const data = source(next)
      group(false, data, body)
      group(true, data, glass)
      high = next
    },
  }
}
