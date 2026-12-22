import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { clamp, ground, offset, angle } from '../../shared/roads'
import { dimensions } from '../../shared/catalog'
import type { Car } from '../../shared/physics'
import { cameraHeights } from './cabinLayout'

export const looks = {
  natural: {
    name: 'Ночь',
    exposure: 0,
    contrast: 1,
    saturation: 1,
    warmth: 0,
    fade: 0,
    bloom: 1,
    vignette: 0.35,
  },
  cinema: {
    name: 'Кино',
    exposure: 0.35,
    contrast: 1.16,
    saturation: 0.85,
    warmth: -0.19,
    fade: 0.08,
    bloom: 1.15,
    vignette: 0.69,
  },
  copper: {
    name: 'Медь',
    exposure: 0.48,
    contrast: 1.09,
    saturation: 1.24,
    warmth: 0.51,
    fade: 0.025,
    bloom: 1.25,
    vignette: 0.46,
  },
  film: {
    name: 'Плёнка',
    exposure: 0.13,
    contrast: 0.97,
    saturation: 0.74,
    warmth: 0.21,
    fade: 0.14,
    bloom: 0.73,
    vignette: 0.55,
  },
  noir: {
    name: 'Моно',
    exposure: 0.46,
    contrast: 1.32,
    saturation: 0,
    warmth: 0,
    fade: 0.015,
    bloom: 0.69,
    vignette: 0.8,
  },
}
export type Look = keyof typeof looks
export type Shot = 'front' | 'rear' | 'profile' | 'overhead' | 'driver' | 'free'
const radians = Math.PI / 180
export function frameCrop(w: number, h: number, ratio: number) {
  const width = ratio > 0 ? Math.min(w, Math.round(h * ratio)) : w
  const height = ratio > 0 ? Math.min(h, Math.round(w / ratio)) : h
  return { width, height, x: Math.floor((w - width) * 0.5), y: Math.floor((h - height) * 0.5) }
}

// Standalone pose, lens and framing. The follow camera keeps its spring
// history parked at the exact frame from which photo mode was entered.
export class PhotoCamera {
  pitch = 0
  yaw = 0
  radius = 6.64
  fov = 39
  roll = 0
  ratio = 0
  high = false
  shot: Shot = 'front'
  look: Look | undefined = 'natural'
  grade = { ...looks.natural }
  depth = 0
  focus = 0
  focalPlane = 6
  readonly eye = new Vector3()
  readonly target = new Vector3()
  private readonly aim = new Vector3()
  constructor(
    readonly car: Car,
    readonly garage: boolean,
    inside: boolean,
  ) {
    this.pose(inside ? 'driver' : 'front')
  }
  get cabin() {
    return this.shot === 'driver'
  }
  get free() {
    return this.shot === 'free'
  }
  pose(shot: Shot) {
    if (shot === 'free') {
      if (this.cabin) this.pose('front')
      this.place()
      this.shot = shot
      return
    }
    const c = this.car
    this.shot = shot
    const portrait = clamp((1.16 - innerWidth / innerHeight) / 0.68)
    this.target.set(c.x, c.y + (c.spec.shape === 'suv' ? 0.88 : 0.73), c.z)
    this.yaw = c.yaw + { front: 2.44, rear: 0.67, profile: Math.PI / 2, overhead: 0.48, driver: 0 }[shot]
    this.pitch =
      shot === 'driver'
        ? 0.155
        : shot === 'overhead'
          ? 1.07
          : shot === 'profile'
            ? 0.043
            : shot === 'rear'
              ? 0.112
              : 0.084
    this.radius = shot === 'overhead' ? (this.garage ? 5.21 : 10.8) : shot === 'profile' ? 7.19 : 6.61
    this.roll = 0
    this.focus = 0
    this.fov = this.cabin ? 71 : Math.round((shot === 'overhead' ? 48 : 39) + portrait * 39)
    this.place()
  }
  reset() {
    this.pose('front')
    this.tone('natural')
    this.depth = this.focus = this.ratio = 0
  }
  tone(key: Look) {
    this.grade = { ...looks[key] }
    this.look = key
  }
  rotate(dx: number, dy: number) {
    const speed =
      (this.free || this.cabin ? this.fov / 42 : 2.8) / Math.max(320, Math.min(innerWidth, innerHeight))
    this.yaw += dx * speed * (this.free || this.cabin ? 1 : -1)
    this.pitch = clamp(
      this.pitch + dy * speed,
      this.free ? -1.5 : this.cabin ? -1 : -0.48,
      this.cabin ? 1 : 1.49,
    )
    if (this.cabin) this.yaw = this.car.yaw + clamp(angle(this.yaw - this.car.yaw), -1.4, 1.4)
  }
  zoom(factor: number) {
    if (this.cabin || this.free) this.fov = clamp(this.fov * factor, 16, 94)
    else this.radius = clamp(this.radius * factor, 2.48, this.garage ? 8.3 : 32)
  }
  move(side: number, forward: number, lift: number) {
    if (this.cabin) {
      this.rotate(side * 68, lift * -68)
      this.zoom(Math.exp(-forward * 0.25))
      return
    }
    const p = this.free ? this.eye : this.target
    const sn = Math.sin(this.yaw),
      cs = Math.cos(this.yaw)
    const travel = this.free ? forward * Math.cos(this.pitch) : forward
    p.x += side * cs + travel * sn
    p.z += -side * sn + travel * cs
    p.y += lift - (this.free ? Math.sin(this.pitch) * forward : 0)
    const c = this.car
    const len = Math.hypot(p.x - c.x, p.z - c.z)
    const range = this.free ? (this.garage ? 8 : 85) : this.garage ? 3 : 16
    if (len > range) {
      p.x = c.x + ((p.x - c.x) * range) / len
      p.z = c.z + ((p.z - c.z) * range) / len
    }
    p.y = clamp(
      p.y,
      this.free ? 0.1 + (this.garage ? 0 : ground(p.x, p.z)) : c.y - 1.63,
      c.y + (this.free ? (this.garage ? 5.2 : 31) : 8),
    )
  }
  pan(dx: number, dy: number) {
    const speed =
      ((this.free ? 3.6 : this.radius) * Math.tan(this.fov * radians * 0.5) * 2) / Math.max(innerHeight, 1)
    this.move(-dx * speed, 0, dy * speed)
  }
  private place() {
    const c = this.car
    const sn = Math.sin(this.yaw),
      cs = Math.cos(this.yaw),
      flat = Math.cos(this.pitch),
      slant = Math.sin(this.pitch)
    if (this.cabin) {
      const key = c.spec.shape
      const [wide, long] = dimensions[key]
      const [height, z] = cameraHeights[key]
      const p = offset(c, -0.405 * wide, z * long)
      this.eye.set(
        p.x,
        c.y + height - c.build.height * 0.027 - c.pitch * z * long - 0.405 * wide * c.roll,
        p.z,
      )
    } else if (!this.free) {
      const t = this.target
      this.eye.set(t.x - this.radius * flat * sn, t.y + this.radius * slant, t.z - this.radius * flat * cs)
    }
    const p = this.eye
    if (!this.cabin) {
      if (this.garage) {
        p.x = clamp(p.x, -8.38, 8.38)
        p.z = clamp(p.z, -8.38, 8.38)
      }
      const floor = this.garage ? 0 : ground(p.x, p.z)
      p.y = clamp(p.y, floor + 0.102, this.garage ? 5.38 : floor + 38)
    }
    if (this.free || this.cabin) this.aim.set(p.x + sn * flat, p.y - slant, p.z + cs * flat)
    else this.aim.copyFrom(this.target)
  }
  position(cam: FreeCamera) {
    this.place()
    cam.position.copyFrom(this.eye)
    cam.rotation.z = 0
    cam.setTarget(this.aim)
    cam.rotation.z = this.roll * radians
    cam.fov = this.fov * radians
    const { x, y, z } = this.eye
    const c = this.car
    const len = Math.max(0.001, Vector3.Distance(this.aim, this.eye))
    const depth =
      ((this.aim.x - x) * (c.x - x) + (this.aim.z - z) * (c.z - z) + (this.aim.y - y) * (c.y + 0.73 - y)) /
      len
    this.focalPlane = this.focus > 0 ? this.focus : this.cabin ? 0.86 : Math.max(1, depth)
  }
}
