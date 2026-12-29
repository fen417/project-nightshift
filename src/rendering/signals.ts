import { signalApproaches } from '../../shared/roadGraph'
import type { StreetSite } from '../../shared/roadside'
import { Batch, pt } from './geometry'

export interface Signal {
  node: number
  road: number
  at: number
  dir: number
}

// Asphalt quads carry the station of the nearby junction in vertex
// alpha. Leave zero for open roads; negative values denote a road end.
// The bias clears the animation tags shared by the vertex shader.
export function junctionPaint(signals: Signal[], ri: number, station: number) {
  const nearest = signals.find((s) => s.road === ri && Math.abs(s.at - station) < 35)
  if (!nearest) return 0
  const through = signals.some((s) => s.road === ri && s.node === nearest.node && s.dir !== nearest.dir)
  return (100 + nearest.at) * (through ? 1 : -1)
}

export function planSignals(): Signal[] {
  return signalApproaches.map(({ node, ri, s, dir }) => ({ node, road: ri, at: s, dir }))
}

// Separate prototypes allow every span and mast to fit its actual
// approach while the whole assembly moves as one breakaway object.
export function signalBase() {
  const b = new Batch()
  b.box([0, 0.59, 0], 0.37, 1.18, 0.4, 0x334056)
  return b
}

export function signalPole() {
  const b = new Batch()
  b.box([0, 0.5, 0], 0.195, 1, 0.195, 0x5e7289)
  return b
}

export function signalArm() {
  const b = new Batch()
  b.box([0, 0, 3], 0.112, 0.112, 6, 0x516075)
  b.beam([0, -1.29, 0], [0, 0, 3], 0.062, 0x506280)
  return b
}

export function signalHead({ node, primary }: NonNullable<StreetSite['signal']>, dark: boolean) {
  const b = new Batch()
  b.box([0, -0.7, 0], 0.85, 1.73, 0.43, 0x16202c)
  for (const on of [false, true]) {
    const p = { x: 0, z: -0.244, yaw: 0 }
    const h = on ? -1.08 : -0.39
    b.box(pt(p, h + 0.26), 0.62, 0.064, 0.34, 0x19273f)
    // streetLight reads the six phase bits of each priority mask.
    const color = dark ? 0x171d26 : ((node % 6) << 16) | (Number(primary) << 8) | Number(on)
    const v = (i: number) =>
      pt(p, h + Math.sin((i * Math.PI) / 6) * 0.244, Math.cos((i * Math.PI) / 6) * 0.244)
    for (let i = 0; i < 12; i += 2) b.quad(v(i), v(i + 1), v(i + 2), pt(p, h), color, dark ? 0 : 17)
  }
  return b
}
