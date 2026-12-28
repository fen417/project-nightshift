export interface TrackCycle {
  count: number
  last: number
  remaining: number[]
}

// Draw without replacement. Keep the unused indices sorted so switching
// to album order mid-cycle never plays an already consumed slot again.
export function trackOrder(count: number, saved?: TrackCycle, random = Math.random) {
  if (!Number.isInteger(count) || count < 1) throw Error('Empty playlist')
  const valid = (index: number) => Number.isInteger(index) && index >= 0 && index < count
  const resume =
    saved?.count === count &&
    valid(saved.last) &&
    Array.isArray(saved.remaining) &&
    saved.remaining.length < count &&
    saved.remaining.every((n, i, list) => valid(n) && n !== saved.last && (!i || list[i - 1] < n))
  let last = resume ? saved.last : -1
  let remaining = resume ? [...saved.remaining] : []
  return (shuffle: boolean): TrackCycle => {
    const fresh = !remaining.length
    if (fresh) remaining = Array.from({ length: count }, (_, i) => i)
    let slot = 0
    if (shuffle) {
      // Exclude the previous closing song on a cycle boundary, with an
      // equal chance for every other title, even with only two tracks.
      const skip = fresh && last >= 0 && count > 1
      slot = Math.floor(random() * (remaining.length - Number(skip)))
      if (skip && slot >= last) slot++
    } else {
      slot = Math.max(
        0,
        remaining.findIndex((index) => index > last),
      )
    }
    last = remaining.splice(slot, 1)[0]
    return { count, last, remaining: [...remaining] }
  }
}
