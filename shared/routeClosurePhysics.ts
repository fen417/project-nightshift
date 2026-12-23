import R from '#rapier'
import { closureShell, type RouteClosure } from './routeClosures'

// One extra fixed body-less collider per active event, not one per chevron.
export function attachRouteClosures(world: R.World, plan: readonly RouteClosure[]) {
  if (!plan.length) return
  const vertices: number[] = [],
    indices: number[] = []
  for (const g of plan)
    closureShell(g, (a, b, c, d) => {
      const i = vertices.length / 3
      vertices.push(...a, ...b, ...c, ...d)
      indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    })
  return world.createCollider(
    R.ColliderDesc.trimesh(
      Float32Array.from(vertices),
      Uint32Array.from(indices),
      R.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED,
    )
      .setFriction(0.02)
      .setRestitution(0.025),
  )
}
