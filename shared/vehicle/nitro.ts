// One reservoir per car, stepped on the same clock as the transmission.
// Releasing the switch fades thrust; the fade consumes gas too.
export const nitroRules = {
  minimumSpeed: 30 / 3.6,
  startCharge: 0.05,
  duration: 4,
  recoveryDelay: 3,
  refill: 20,
  spool: 0.28,
  release: 0.18,
  extraDrive: 0.46,
} as const

export interface NitroState {
  nitroCharge: number
  nitroLevel: number
  nitroDelay: number
}

export function stepNitro(s: NitroState, dt: number, held: boolean, rolling: boolean, canBoost: boolean) {
  const n = nitroRules
  const feed = held && rolling && canBoost && (s.nitroCharge >= n.startCharge || s.nitroLevel > 0)
  const level =
    !rolling || !canBoost
      ? 0
      : feed
        ? Math.min(1, s.nitroLevel + dt / n.spool)
        : Math.max(0, s.nitroLevel - dt / n.release)
  s.nitroLevel = Math.min(level, (s.nitroCharge * n.duration) / dt)
  if (s.nitroLevel > 0) {
    s.nitroCharge = Math.max(0, s.nitroCharge - (s.nitroLevel * dt) / n.duration)
    s.nitroDelay = n.recoveryDelay
  } else {
    if (!held) s.nitroDelay = Math.max(0, s.nitroDelay - dt)
    if (!held && rolling && !s.nitroDelay) s.nitroCharge = Math.min(1, s.nitroCharge + dt / n.refill)
  }
  return 1 + n.extraDrive * s.nitroLevel
}
