import { lumenCivic } from './lumenCivic'
import { lumenBlocks } from '../../../shared/lumen'
import { alleyHitsRect } from '../../../shared/serviceAlleys'
import { lumenParcels } from '../../../shared/lumenParcels'
import type { Landscape } from './kit'
import { registerLumenArchitecture } from './lumenArchitecture'
import { registerDistrictRetail } from './retailArcade'

// Keep the public map's original address plan intact. Only physical shells,
// retail fittings and the offline bake use this reserved street parcel list.
export const lumenStreetParcels = () => lumenParcels(lumenBlocks).filter(p => !alleyHitsRect(p.front, p.width, p.depth, 3.2))

/** The exact same parcel plan drives the road setbacks, visible shells and shoppable-looking frontages.
 * During offline baking only tiered callbacks are registered. No skyline meshes or lamp atlas are built. */
export function registerLumen(
  landscape: Pick<Landscape, 'detail'> & Partial<Pick<Landscape, 'light' | 'far'>>,
) {
  const parcels = lumenStreetParcels()
  registerLumenArchitecture(landscape, parcels)
  registerDistrictRetail(landscape, parcels)
  lumenCivic(landscape)
}
