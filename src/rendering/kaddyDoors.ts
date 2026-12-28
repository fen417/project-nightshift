import type { Mesh } from '@babylonjs/core/Meshes/mesh'

type Binding = {
  mesh: Mesh
  ranges: number[]
  rest?: Float32Array
  points?: Float32Array
}

const ease = (t: number) => {
  t = Math.min(1, Math.max(0, t))
  return t * t * (3 - 2 * t)
}

// Garage only. The body, glazing and interior each keep their normal draw
// call. Only the position streams change during the short door movement.
// All offsets below index floats in a position stream (three per vertex).
export class KaddyDoors {
  constructor(private readonly wideArches: boolean) {}
  private bindings: Binding[] = []
  private travel = 0

  bind(mesh: Mesh, ranges: number[]) {
    if (ranges.length) this.bindings.push({ mesh, ranges })
  }

  update(open: boolean, dt: number) {
    // Wait for the detailed body and glazing before moving the trim.
    if (this.bindings.length < 3 || this.travel === Number(open)) return
    const t = (this.travel = Math.max(0, Math.min(1, this.travel + ((open ? 1 : -1) * dt) / 0.97)))
    // The forward roller has to leave the seal before the leaf passes
    // over the rear quarter and the optional wide arch extensions.
    const out = (this.wideArches ? 0.337 : 0.247) * ease(t / 0.31)
    const back = 0.807 * ease((t - 0.18) / 0.82)
    for (const binding of this.bindings) {
      const { mesh, ranges } = binding
      if (!binding.points) {
        const source = mesh.getVerticesData('position')!
        binding.rest = Float32Array.from(source)
        binding.points = binding.rest.slice()
        mesh.setVerticesData('position', binding.points, true, 3)
      }
      const p = binding.points,
        base = binding.rest!
      for (let k = 0; k < ranges.length; k += 2)
        for (let i = ranges[k]; i < ranges[k + 1]; i += 3) {
          p[i] = base[i] + Math.sign(base[i]) * out
          p[i + 2] = base[i + 2] - back
        }
      mesh.updateVerticesData('position', p, false, false)
    }
  }
}

// Remember the movable groups before they are flattened. UV projection
// can split a vertex on a print boundary. Its copies share the same motion.
export function slidingRanges(parts: { name: string; positions: Float32Array }[], copies: number[]) {
  const ranges: number[] = []
  let offset = 0
  for (const p of parts) {
    const end = offset + p.positions.length
    if (p.name.startsWith('slide')) ranges.push(offset, end)
    offset = end
  }
  const count = ranges.length
  for (const source of copies) {
    const x = source * 3
    for (let j = 0; j < count; j += 2)
      if (x >= ranges[j] && x < ranges[j + 1]) {
        ranges.push(offset, offset + 3)
        break
      }
    offset += 3
  }
  return ranges
}
