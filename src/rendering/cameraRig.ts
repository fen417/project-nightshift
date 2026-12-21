import type { Run } from '../../shared/race'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { dimensions } from '../../shared/catalog'
import type { Car } from '../../shared/physics'
import { angle, clamp, ground, offset } from '../../shared/roads'
import { settings } from '../settings'

export const cameraNames = ['Погоня', 'Салон', 'Капот', 'Бампер']
export interface Orbit {
  orbit: number
  elevation: number
  zoom: number
  inspectMode: boolean
}

export class CameraRig {
  private heading = 0
  private height = 0
  private speedFov = 0
  private aim = new Vector3()
  private lean = 0
  private forward = 0
  snap(car: Car) {
    this.heading = car.yaw
    this.height = car.y
    this.speedFov = this.forward = this.lean = 0
  }
  replay(cam: FreeCamera, c: Car, run: Run, shot: number) {
    if (shot === 1 || shot >= 4) return
    const route = run.route,
      at = run.event.start + run.progress
    const lane = route.nearest(c).lane
    // Slide towards the inside as the car approaches the kerb.
    const side = 1 - 2 * clamp((lane - 1) / 5)
    const zoom = clamp(innerHeight / innerWidth - 0.74, 0, 1)
    let eye: { x: number; z: number }, h: number, fov: number
    if (shot === 0) {
      // Track the car from a roadside vantage point, then cut to the
      // opposite side. The position is fixed within each shot.
      const section = Math.floor(Math.max(0, run.progress) / 52)
      const station = run.event.start + 52 * section + 36
      const lateral = (section % 2 ? 1 : -1) * Math.min(8.64, route.halfWidth - 0.92)
      eye = route.at(station, lateral)
      h = 3.1
      const d = Math.hypot(c.x - eye.x, c.z - eye.z)
      fov = clamp(2 * Math.atan((4.35 + zoom * 4) / Math.max(4, d)), 0.34, 1.35)
      if (d < 6.3) h += (6.3 - d) * 0.38
    } else if (shot === 2) {
      eye = offset(c, side * 3.27, 6.14)
      h = 1.67
      fov = 0.75 + 0.64 * zoom
    } else {
      eye = route.at(at - 4.9, clamp(lane + side * 4.25, -7, 7))
      h = 5.7
      fov = 0.91 + 0.54 * zoom
    }
    cam.position.set(eye.x, ground(eye.x, eye.z) + h, eye.z)
    cam.setTarget(this.aim.set(c.x, c.y + 0.66, c.z))
    cam.rotation.z = 0
    cam.fov = fov
  }
  position(cam: FreeCamera, c: Car, index: number, back: boolean, dt: number, time: number, orbit: Orbit) {
    const aspect = innerWidth / innerHeight
    if (index === 4) {
      const p = offset({ x: c.x, z: c.z, yaw: orbit.orbit }, 0, -orbit.zoom)
      cam.position.set(p.x, c.y + orbit.elevation, p.z)
      cam.setTarget(this.aim.set(c.x, c.y + (c.spec.shape === 'suv' ? 0.9 : 0.76), c.z))
      const frameWidth = orbit.inspectMode
        ? 0.858
        : innerWidth <= 660
          ? Math.max(0.9, (0.5 * aspect) / 0.48)
          : Math.max(1.2, 0.86 / (1 - Math.max(0.32, 335 / innerWidth)))
      cam.fov = Math.max(0.48, 2 * Math.atan((frameWidth * 0.5) / aspect))
      return
    }
    const velocity = Math.abs(c.speed),
      chase = index === 0
    const shape = c.spec.shape,
      [width, length] = dimensions[shape]
    const [eyeHeight, seatForward, panelHeight] = {
      coupe: [1.081, -0.202, 1.211],
      fastback: [1.12, -0.189, 1.271],
      yarix: [1.145, -0.19, 1.26],
      volf: [1.194, -0.188, 1.31],
      verto: [1.215, -0.173, 1.35],
      hatch: [1.111, -0.19, 1.24],
      sedan: [1.107, -0.184, 1.236],
      gt: [1.064, -0.123, 1.179],
      sport: [1.014, -0.085, 1.144],
      suv: [1.268, -0.161, 1.42],
    }[shape]
    const k = 1 - Math.exp(-dt * 9)
    this.heading += angle(c.yaw - this.heading) * (1 - Math.exp(-dt * settings.follow))
    this.height += (c.y - this.height) * (1 - Math.exp(-dt * 16))
    this.speedFov += (velocity * 0.00246 - c.accel * 0.0016 - this.speedFov) * (1 - Math.exp(-dt * 5))
    this.lean += (clamp(c.roll * 0.62, -0.047, 0.047) - this.lean) * k
    this.forward += (clamp(c.accel * 0.004, -0.05, 0.038) - this.forward) * k
    const yaw = (chase ? this.heading : c.yaw) + (back ? Math.PI : 0)
    const anchor = { x: c.x, z: c.z, yaw }
    const retreat = back && !chase
    const driver = index === 1 && !retreat
    const x = driver ? -0.405 * width : 0
    const z = retreat
      ? 2.62 * length
      : chase
        ? -6.67 - settings.offset - (aspect < 0.9 ? 1.3 : 0) - this.forward * 5
        : index === 1
          ? (seatForward + settings.seatDepth - this.forward * 0.44) * length
          : index === 2
            ? 1.08 * length
            : 2.465 * length
    const pos = offset(anchor, x, z)
    const high = retreat
      ? 1.32
      : chase
        ? 2.71 + settings.offset * 0.21 + settings.chaseHeight
        : index === 1
          ? eyeHeight + settings.seatHeight - c.build.height * 0.027 + this.forward * 0.36
          : index === 2
            ? panelHeight + settings.hoodHeight - c.build.height * 0.027
            : 0.49 + settings.bumperHeight
    const shake = c.impact * Math.sin(time * 109) * 0.073
    const anglePitch = chase ? 0 : (-c.pitch * z + c.roll * x) * (back ? -0.4 : 0.74)
    const y = chase ? this.height : c.y
    cam.position.set(pos.x, y + high + anglePitch + shake, pos.z)
    const gaze = chase ? 10 : retreat ? 18 : index === 1 ? 13 : index === 2 ? 20 : 26
    const look = offset(anchor, x, gaze)
    const target = chase
      ? 0.84 + ground(look.x, look.z) - ground(c.x, c.z)
      : retreat
        ? 0.82 + ground(look.x, look.z) - ground(c.x, c.z)
        : (index === 1 ? high - 1.14 : index === 2 ? 0.49 : 1.16) - c.pitch * 9
    cam.setTarget(this.aim.set(look.x, c.y + target, look.z))
    cam.rotation.z = driver ? this.lean : 0
    const fov = retreat
      ? settings.fov + 3
      : [settings.fov, settings.cabinFov, settings.hoodFov, settings.bumperFov][index]
    cam.fov = (fov * Math.PI) / 180 + this.speedFov
  }
}
