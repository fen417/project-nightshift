import type { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'

// Original generated alpha-matted fir, pine, plane tree and copper beech. Every
// tree-card consumer (parks, verges, background instances, reflection passes)
// samples these four rectangles. No additional material, sampler or draw call.
const top = 13 * 128, width = 2048, height = 384
type Swap = { original?: ImageData }
const swaps = new WeakMap<DynamicTexture, Swap>()

export function setFoliageTier(atlas: DynamicTexture, ultra: boolean) {
  const state = swaps.get(atlas)
  if (!ultra) {
    if (!state) return
    swaps.delete(atlas)
    if (state.original && atlas.getInternalTexture()) {
      const g = atlas.getContext() as CanvasRenderingContext2D
      g.putImageData(state.original, 0, top)
      atlas.update()
    }
    return
  }
  if (state) return
  const swap: Swap = {}
  swaps.set(atlas, swap)
  const image = new Image()
  image.onload = () => {
    // A tier change or scene disposal while the optional texture is loading
    // must not repaint the Low atlas. The old row survives on an HTTP error.
    if (swaps.get(atlas) !== swap || !atlas.getInternalTexture()) return
    const g = atlas.getContext() as CanvasRenderingContext2D
    swap.original = g.getImageData(0, top, width, height)
    g.clearRect(0, top, width, height)
    g.drawImage(image, 0, top, width, height)
    atlas.update()
  }
  image.src = new URL('./canopy-041.webp', import.meta.url).href
}
