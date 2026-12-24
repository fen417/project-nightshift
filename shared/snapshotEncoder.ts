// One instance per authority / frozen start roster. RaceHost produces a new
// immutable snapshot object each tick. A slow recipient can still request the
// older object from its own LatestSend slot, without borrowing a newer frame.
// Weak keys keep no history after the delivery queues release their snapshots.
export function shareSnapshotEncoding<K extends object, A extends unknown[], V>(
  encode: (key: K, ...args: A) => V,
) {
  const encoded = new WeakMap<K, V>()
  return (key: K, ...args: A): V => {
    const prior = encoded.get(key)
    if (prior !== undefined) return prior
    const bytes = encode(key, ...args)
    if (bytes !== undefined) encoded.set(key, bytes)
    return bytes
  }
}
