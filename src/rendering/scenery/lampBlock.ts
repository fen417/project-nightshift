import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { IndicesArray } from '@babylonjs/core/types'
import { roads, type Pose } from '../../../shared/roads'
import { streetPlan } from '../../../shared/police/sites'
import type { StreetSite } from '../../../shared/roadside'
import type { GroundLight } from '../groundLight'
import { Batch } from '../geometry'
import { Front } from '../frontage'
import { streetLamp } from '../fixtures'
import { shoulderLamp } from './shoulder'

type Lamp = { point: Pose; site: StreetSite }

export function lampBlocks() {
  const blocks = roads.map(() => new Map<number, Lamp[]>())
  for (const { point, site } of streetPlan()) {
    if (!site?.lamp) continue
    const key = Math.floor(site.s / 128) * 128, map = blocks[site.ri]
    let group = map.get(key)
    if (!group) map.set(key, (group = []))
    group.push({ point, site })
  }
  return blocks
}

function model(a: Front, site: StreetSite, glow?: Batch, light?: GroundLight) {
  const { ri, side, lamp, target } = site
  const style = lamp!.style
  if (style === 'highway' || style === 'works' || style === 'coast') shoulderLamp(a, ri, side, glow, light)
  else streetLamp(a, ri, target!, side, glow, light)
}

// Only the falling copy uses thin instances. No glow, lens or emissive
// trim should survive the instant the socket shears.
export function fallenLamp(site: StreetSite) {
  const b = new Batch()
  model(new Front(b, { x: 0, z: 0, yaw: 0 }, 0), site)
  for (let i = 3; i < b.col.length; i += 4) {
    if (b.col[i] !== 2 && b.col[i] !== 2.0625) continue
    b.col[i] = 0
    b.col[i - 3] = 0.13
    b.col[i - 2] = 0.16
    b.col[i - 1] = 0.19
  }
  return b
}

// Only edit triangles belonging to this lamp. Do not retain a separate
// vertex copy or a mesh per post. The renderer can keep its existing draws,
// culling and reflection groups, even with all lamps visible.
class IndexRange {
  private saved?: IndicesArray
  end = 0
  constructor(readonly start: number) {}
  show(mesh: Mesh | undefined, visible: boolean) {
    if (!mesh || visible === !this.saved || this.start === this.end) return
    const indices = mesh.getIndices()
    if (!indices) return
    if (this.saved) {
      for (let i = this.start; i < this.end; i++) indices[i] = this.saved[i - this.start]
      this.saved = undefined
    } else {
      this.saved = indices.slice(this.start, this.end)
      indices.fill(0, this.start, this.end)
    }
    mesh.updateIndices(indices)
    // A cached subset can outlive both a hit and a subsequent reset.
    // Invalidate it even on backends that update the same index buffer.
    if (mesh.metadata?.shadowFootprint) mesh.metadata.shadowRevision = (mesh.metadata.shadowRevision ?? 0) + 1
  }
}

export class LampBlock {
  body?: Mesh
  halo?: Mesh
  draw(geo: Batch, glow: Batch, light: GroundLight, { site, point }: Lamp) {
    const body = new IndexRange(geo.idx.length), halo = new IndexRange(glow.idx.length)
    light.fixture(site.lamp!.id, () => {
      model(new Front(geo, point, site.base), site, glow, light)
      body.end = geo.idx.length
      halo.end = glow.idx.length
    }, this.visibility(body, halo))
  }
  // Keep this closure independent of the large temporary vertex arrays.
  private visibility(body: IndexRange, halo: IndexRange) {
    return (visible: boolean) => {
      body.show(this.body, visible)
      halo.show(this.halo, visible)
    }
  }
}
