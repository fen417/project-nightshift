import { lumenCivic } from './lumenCivic'
import { lumenBlocks } from '../../../shared/lumen'
import { lumenParcels } from '../../../shared/lumenParcels'
import type { Landscape } from './kit'
import { registerLumenArchitecture } from './lumenArchitecture'
import { registerDistrictRetail } from './retailArcade'

/** The exact same parcel plan drives the road setbacks, visible shells and shoppable-looking frontages.
 * During offline baking only tiered callbacks are registered. No skyline meshes or lamp atlas are built. */
export function registerLumen(
  landscape: Pick<Landscape, 'detail'> & Partial<Pick<Landscape, 'light' | 'far'>>,
) {
  const parcels = lumenParcels(lumenBlocks)
  registerLumenArchitecture(landscape, parcels)
  registerDistrictRetail(landscape, parcels)
  lumenCivic(landscape)
}
