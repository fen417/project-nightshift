import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import { fitBumperTips } from './bumperFit'
import { studioParts } from './studioTrim'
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
    vent: [0x151b2b, 15],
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
) {
  const palette = materials(b)
  const shape = models[b.id].shape
  // Each Yarix and Volf part, including the optional bolt-on packages, is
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
  let high = grade >= 2
  const source = (hi: boolean) => (hi ? refinedVehicleAsset(asset, shape) : asset)
  function group(windows: boolean, partsSource: VehicleAsset, target?: Mesh) {
    const original = partsSource.flatMap((g) => {
      const [option, name] = g.name.includes('__') ? g.name.split('__') : ['', g.name]
      if (!enabled.has(option) || (name === 'tint' || name === 'opticglass') !== windows) return []
      // Every vented or raised bonnet replaces the entire panel.
      // The contrast option alone reuses the stock die.
      if (fitted && b.hood >= 2 && g.name === 'hood') return []
      if (fitted && b.hood === 7 && name === 'hood') return [{ ...g, kind: 14, color: palette.carbon[0] }]
      // Civilian LODs share an opaque material with the body.
      if (name === 'opticglass' && !translucent) return []
      const [color, mode] = palette[name]
      const kind = option === 'vinyl' && b.vinyl === 2 ? 3 : mode
      return [{ ...g, kind, color }]
    })
    const parts = original.map((p) =>
      compactOpponent
        ? { ...p, ...raceMesh(p, partsSource !== asset), kind: p.kind, color: p.color, name: p.name }
        : p,
    )
    if (!windows && (b.aero || b.layers?.length || b.vinyl >= 4))
      parts.push(
        ...studioParts(
          original.filter(
            (p) =>
              (p.kind === 1 || p.name === 'hood7__hood') && /(^|__)(paint|hood|roof|accent)$/.test(p.name),
          ),
          b,
        ),
      )
    if (!windows) {
      if (!fitted) parts.push(...bodyTuningParts(b, partsSource, partsSource !== asset))
      parts.push(...neonParts(b))
    }
    const count = parts.reduce((n, p) => n + p.positions.length / 3, 0)
    const positions = new Float32Array(3 * count),
      uvs = new Float32Array(2 * count),
      normals = new Float32Array(3 * count),
      colors = new Float32Array(4 * count)
    const total = parts.reduce((n, p) => n + p.indices.length, 0)
    const indices = count > 65535 ? new Uint32Array(total) : new Uint16Array(total)
    let start = 0,
      it = 0
    for (const p of parts) {
      positions.set(p.positions, start * 3)
      if ('uvs' in p && p.uvs instanceof Float32Array) uvs.set(p.uvs, start * 2)
      if (p.kind === 27) {
        const heights = p.positions.filter((_, i) => i % 3 === 1)
        const y0 = Math.min(...heights),
          dy = Math.max(...heights) - y0
        for (let i = 0; i < p.positions.length; i += 3) {
          const x = p.positions[i]
          const offset = x - Math.sign(x) * 1.028
          uvs[2 * (start + i / 3)] = 0.5 - Math.sign(x) * 0.333 - offset * 1.53
          uvs[2 * (start + i / 3) + 1] = 0.06 + (0.88 * (p.positions[i + 1] - y0)) / dy
        }
      }
      // Front and rear plates share a livery but have different stamping sizes
      // and mounting heights, including a high hatch mount on the two MPVs.
      if (p.kind === 26 || p.kind === 21) {
        const y0 = Math.min(...p.positions.filter((_, i) => i % 3 === 1))
        const front = p.kind === 26
        for (let i = 0; i < p.positions.length; i += 3) {
          uvs[2 * (start + i / 3)] = 0.5 + p.positions[i] / (front ? -0.463 : 0.517)
          uvs[2 * (start + i / 3) + 1] = 0.75 + (0.25 * (p.positions[i + 1] - y0)) / (front ? 0.12 : 0.146)
        }
      }
      normals.set(p.normals, start * 3)
      if (/^(front|rear)\d+__/.test(p.name))
        fitBumperTips(shape, positions, normals, start * 3, start * 3 + p.positions.length)
      const c = [(p.color >> 16) / 255, ((p.color >> 8) & 255) / 255, (p.color & 255) / 255, p.kind + 32]
      const contact = p.contact
      if (contact) {
        // Baked cavity shading is part of the existing colour buffer. Keep
        // the material selector in alpha and all moving lights untouched.
        for (let i = 0; i < contact.length; i++) {
          const fade = contact[i] / 255,
            offset = 4 * (i + start)
          colors[offset] = c[0] * fade
          colors[offset + 1] = c[1] * fade
          colors[offset + 2] = c[2] * fade
          colors[offset + 3] = c[3]
        }
      } else for (let i = 0; i < p.positions.length / 3; i++) colors.set(c, 4 * (i + start))
      for (const ix of p.indices) indices[it++] = start + ix
      start += p.positions.length / 3
    }
    const data = new VertexData()
    Object.assign(data, { positions, normals, colors, indices, uvs })
    const m = target ?? new Mesh(windows ? 'glazing' : 'coachwork', scene)
    data.applyToMesh(m)
    if (!target) m.material = mat
    m.isPickable = m.hasVertexAlpha = false
    return m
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
