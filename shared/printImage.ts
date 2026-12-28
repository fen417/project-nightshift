// Uploaded files never travel through storage or the network. The saved
// transfer is only a tiny 16-colour RGBA palette and bounded pixel runs.
export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
export const maxImageLength = 2500
export const maxImagePixels = 16384
const header = 4 + 16 * 4
export function readPrintImage(data: unknown, paint = false) {
  if (
    typeof data !== 'string' ||
    data.length <= header ||
    data.length > maxImageLength ||
    !/^[A-Za-z0-9_-]+$/.test(data)
  )
    return
  const at = (i: number) => alphabet.indexOf(data[i])
  const width = at(0) * 64 + at(1),
    height = at(2) * 64 + at(3)
  const count = width * height
  if (!width || !height || width > 224 || height > 224 || count > maxImagePixels) return
  const pixels = paint ? new Uint8ClampedArray(count * 4) : undefined
  let cursor = 0
  for (let i = header; i < data.length; i++) {
    const token = at(i),
      color = 4 + (token % 16) * 4
    let length = 1 + (token >> 4)
    if (length === 4) {
      if (++i === data.length) return
      length += at(i)
    }
    if (cursor + length > count) return
    if (pixels) {
      for (let k = 0; k < 4; k++) {
        const value = Math.round((at(color + k) * 255) / 63)
        for (let j = cursor; j < cursor + length; j++) pixels[4 * j + k] = value
      }
    }
    cursor += length
  }
  if (count === cursor) return { width, height, pixels }
}
