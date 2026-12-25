import { sceneSamples } from './renderBudget'

/** Hardware AA is a separate request, not a side effect of enabling/disabling
 * post effects. Sampleable single-sample depth takes precedence over MSAA. */
export function requestedSceneSamples(
  msaa: number,
  depth: boolean,
  photo: boolean,
  pixels: number,
  supported: readonly number[],
) {
  if (depth || photo || (msaa !== 1 && msaa !== 2)) return 1
  return sceneSamples(msaa + 1, pixels, supported)
}

/** Lens executes at the output viewport, not the size of its input texture.
 * Bloom's extraction and blur buffers are always sampled at quarter scale.
 * The final screen-space optics retain the original full-size scene/depth. */
export const bloomRatio = 0.25
