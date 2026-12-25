// Shared normalized UV layout. All sticker IDs are append-only, including
// the three legacy graphics in the upper half. UVs use the GL convention
// (bottom-left origin), not the canvas pixel convention.
export const atlasWidth = 2048
export const atlasHeight = 2048
export const extraColumns = 4
export const extraRows = 9
// Integer height leaves a transparent 16 px safety strip below row nine.
export const extraCellHeight = 112
export const stickerCount = 37
export function stickerUvRect(id: number): [number, number, number, number] | undefined {
  if (!Number.isInteger(id) || id < 1 || id >= stickerCount) return undefined
  if (id <= 3) return [0, 0.875 - 0.125 * id, 1, 0.125]
  const tile = id - 4
  return [
    (tile % extraColumns) / extraColumns,
    0.5 - (1 + Math.floor(tile / extraColumns)) * (extraCellHeight / atlasHeight),
    1 / extraColumns,
    extraCellHeight / atlasHeight,
  ]
}
