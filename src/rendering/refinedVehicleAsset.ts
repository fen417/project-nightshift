import type { VehicleAsset } from './glb'
import type { Model } from '../../shared/catalog'
import { refineCoachwork } from './coachworkFinish'
import { refineVehicleOptics } from './vehicleOptics'

// The expensive immutable skin/optic refinements are independent of garage
// paint, decals, damage and dynamic materials. Retain only three recent shapes
// across GC on the weak lower-level caches; no unbounded per-build snapshots.
type Entry = { original: VehicleAsset; shape: Model['shape']; refined: VehicleAsset }
const recent: Entry[] = []
export function refinedVehicleAsset(original: VehicleAsset, shape: Model['shape']) {
  // SCP-10 has the pressed surfaces, reflector facets and grille in its GLB.
  if (shape === 'yarix') return original
  const at = recent.findIndex((x) => x.original === original && x.shape === shape)
  if (at >= 0) {
    const [value] = recent.splice(at, 1)
    recent.push(value)
    return value.refined
  }
  const refined = refineVehicleOptics(refineCoachwork(original, shape), shape)
  recent.push({ original, shape, refined })
  if (recent.length > 3) recent.shift()
  return refined
}
