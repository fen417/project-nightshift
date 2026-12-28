import type { Run } from '../../shared/race'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import profiles from '../../shared/bodyProfiles.json'
import { baseHeight, cameraHeights, inspectionEye } from './cabinLayout'
import { dimensions } from '../../shared/catalog'
import type { VehiclePose } from './vehiclePose'
import type { Car } from '../../shared/physics'
import { angle, clamp, ground, offset } from '../../shared/roads'
import { velocityAperture, roadVibration } from './streetOptics'
import { settings } from '../settings'
import { chaseIntent, damping } from './cinematic'
import { ImpactMotion } from './impactMotion'

export const cameraNames = ['Погоня', 'Салон', 'Капот', 'Бампер']
export interface Orbit {
  orbit: number
  elevation: number
  zoom: number
  inspectMode: boolean
  garageHeight: number
}

// Mount X, eye height, station Z, heading, downward pitch and half field of view.
const ionInspection = {
  cabin: [0, 0.993, -0.407, 0, -0.305, 0.611],
  driver: [-0.405, 0.964, -0.229, 0.142, -0.411, 0.522],
  passenger: [0.32, 0.98, -0.223, -0.448, -0.363, 0.512],
  panel: [0.046, 0.813, -0.101, -0.09, -0.248, 0.41],
  console: [0.086, 0.909, -0.234, -0.249, -0.829, 0.495],
  door: [-0.283, 0.858, -0.186, -1.095, -0.538, 0.548],
  seats: [0, 1.042, 0.324, Math.PI, -0.416, 0.632],
}

const oriaInspection = {
  cabin: [0, 1.091, -0.526, 0, -0.316, 0.614],
  driver: [-0.405, 1.092, -0.263, 0.151, -0.396, 0.518],
  passenger: [0.321, 1.058, -0.316, -0.385, -0.356, 0.515],
  panel: [0.048, 0.871, -0.119, -0.103, -0.279, 0.453],
  console: [0.095, 0.983, -0.249, -0.269, -0.928, 0.486],
  door: [-0.354, 0.905, -0.139, -0.963, -0.524, 0.508],
  seats: [0, 1.209, 0.502, Math.PI, -0.364, 0.576],
}

// Garage look-around is independent of the player's seat settings, road
// camera and the orbit outside the car. Both viewpoints stay inside the glass.
export class CabinInspection {
  private yaw = 0
  private pitch = 0
  private zoom = 1
  private aim = new Vector3()
  constructor(readonly key: 'cabin' | 'seats' | 'console' | 'door' | 'driver' | 'passenger' | 'panel') {}
  drag(dx: number, dy: number) {
    const speed = (1.3 * this.zoom) / Math.max(320, Math.min(innerWidth, innerHeight))
    this.yaw = clamp(this.yaw - speed * dx, -1.23, 1.23)
    this.pitch = clamp(this.pitch + speed * dy, -0.87, 0.91)
  }
  scale(factor: number) {
    this.zoom = clamp(this.zoom * factor, 0.34, 1.23)
  }
  position(cam: FreeCamera, car: Car, full: boolean, garageHeight: number) {
    const shape = car.spec.shape,
      [width, length] = dimensions[shape],
      p = profiles[shape],
      lift = baseHeight[shape],
      seats = this.key === 'seats'
    const y =
      (seats ? p.height - (p.crown < 0.13 ? 0.231 : 0.142) : inspectionEye.y + lift + (shape === 'kaddy' ? 0.09 : 0)) -
      car.build.height * 0.027
    const aspect = innerWidth / innerHeight
    const height = full ? 1 : Math.max(.48,garageHeight)
    const viewport = aspect / height
    const tight = clamp((1.24 - viewport) / 0.75)
    const narrow = clamp((1.65 - viewport) / 0.93)
    const vertical = clamp((0.85 - viewport) / 0.4)
    if (shape === 'sport' || shape === 'sedan') {
      const views = shape === 'sedan' ? oriaInspection : ionInspection
      const [a, b, c, heading, tilt, field] = views[this.key]
      const x = a * width, eye = b - car.build.height * 0.027, z = c * length
      const yaw = heading + this.yaw, pitch = clamp(tilt + this.pitch, -1.53, 1.45)
      cam.position.set(x, eye, z)
      cam.setTarget(this.aim.set(x + Math.sin(yaw) * Math.cos(pitch), eye + Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch)))
      cam.rotation.z = 0
      cam.fov = 2 * Math.atan(Math.tan(field + 0.167 * narrow + 0.087 * vertical) * this.zoom / height)
      return
    }
    if (this.key === 'driver' || this.key === 'passenger' || this.key === 'panel') {
      // Passenger-side photograph, driver sightline, and close-up of the
      // grille, climate unit and slot-loading radio in one camera model.
      const [a, b, c, heading, tilt, field] = this.key === 'driver'
        ? [-0.405, -0.041, -0.243, 0.152, -0.341, 0.566]
        : this.key === 'passenger'
          ? [0.276, 0.025, -0.338, -0.339, -0.39, 0.496]
          : [0.063, -0.232, -0.072, -0.117, -0.47, 0.502]
      const x = a * width, z = c * length, eye = y + b
      const yaw = heading + this.yaw, pitch = tilt + this.pitch
      cam.position.set(x, eye, z)
      cam.setTarget(this.aim.set(x + Math.sin(yaw) * Math.cos(pitch), eye + Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch)))
      cam.rotation.z = 0
      cam.fov = 2 * Math.atan((Math.tan(field + 0.148 * narrow) * this.zoom) / height)
      return
    }
    if (this.key === 'console' || this.key === 'door') {
      // Look down from between the seats. Keep the selector and the entire
      // hanging lead in frame when the workshop dock occupies the lower half.
      const door = this.key === 'door'
      const x = (door ? -0.63 : -0.064) * width, eye = y - (door ? 0.161 : 0.167), z = (door ? 0.052 : -0.303) * length
      const yaw = (door ? -0.355 : 0.101) + this.yaw
      const pitch = Math.max(-1.535, (door ? -0.742 : -0.866) + this.pitch)
      cam.position.set(x, eye, z)
      cam.setTarget(this.aim.set(x + Math.sin(yaw) * Math.cos(pitch), eye + Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch)))
      cam.rotation.z = 0
      const wide = door ? 0.471 + 0.154 * narrow : 0.581 + vertical * 0.049
      cam.fov = 2 * Math.atan((Math.tan(wide) * this.zoom) / height)
      return
    }
    // Verto's tall front seatbacks sit on either side of the inspection
    // point. Ease forward between them when turning to a door or framing
    // the dashboard in portrait, keeping the central wide shot unchanged.
    const slide = (shape === 'verto' || shape === 'kaddy') && !seats
      ? clamp(Math.max(narrow * 1.32, (Math.abs(this.yaw) - 0.075) / 0.66))
      : 0
    const z = seats ? Math.min(shape === 'kaddy' ? 0.228 : 0.419, p.crown + 0.342) * length
      : (inspectionEye.z + 0.298 * slide * slide * (3 - 2 * slide)) * length
    const x = seats ? 0 : (inspectionEye.x - 0.15 * narrow - 0.105 * vertical) * width
    cam.position.set(x, y, z)
    const yaw = (seats ? Math.PI + 0.355 * vertical : 0.044 + 0.1 * narrow - 0.165 * vertical) + this.yaw
    const pitch = (seats ? (p.crown < 0.13 ? -0.307 : -0.452) : shape === 'kaddy' ? -0.207 : -0.312) + this.pitch
    cam.setTarget(
      this.aim.set(
        x + Math.sin(yaw) * Math.cos(pitch),
        y + Math.sin(pitch),
        z + Math.cos(yaw) * Math.cos(pitch),
      ),
    )
    cam.rotation.z = 0
    const fov = (seats ? (p.crown < 0.13 ? 1.265 : 1.108) : shape === 'kaddy' ? 1.246 : 1.092) + tight * 0.35 + narrow * 0.153
    cam.fov = 2 * Math.atan((Math.tan(fov * 0.5) * this.zoom) / height)
  }
}

export class CameraRig {
  private readonly recoil = new ImpactMotion()
  private heading = 0
  private height = 0
  private speedFov = 0
  private aim = new Vector3()
  private lean = 0
  private forward = 0
  private chaseTravel = 0
  private chaseLift = 0
  private chaseGaze = 10
  snap(car: Car) {
    this.recoil.reset(car)
    this.heading = car.yaw
    this.height = car.y
    this.speedFov = this.forward = this.lean = 0
    this.chaseTravel = this.chaseLift = 0
    this.chaseGaze = 10
  }
  // Compose the final physics pose. Try the kerb-free side first and avoid
  // putting the camera in another finisher, even on a four-wide drag strip.
  finish(cam: FreeCamera, cars: Car[], run: Run) {
    const c = cars[0]
    const road = run.route
    const near = road.nearest(c)
    const sign = near.lane > 0 ? -1 : 1
    const won = !run.failed && run.position === 1
    let score = -Infinity
    for (const [bx, bz, bh] of [
      [3.87, 4.76, 1.24],
      [-3.87, 4.76, 1.24],
      [3.42, -5.08, 1.52],
      [-3.42, -5.08, 1.52],
      [1.3, 4.37, 3.35],
      [1.13, -4.54, 3.42],
    ]) {
      // Finish-line photographer: low, tight front-quarter for a win; a higher
      // documentary side angle retains the pack for a placing or a DNF.
      const x = bx * (won ? .94 : 1.32), z = bz * (won ? 1 : .78), h = bh + (won ? -.16 : 1.15)
      const p = offset(c, x * sign, z)
      const gutter = road.halfWidth - road.nearest(p).d
      let value = Math.min(gutter, 1.6) + (z > 0 ? 1.4 : 0) - h * 0.55
      const dx = p.x - c.x,
        dz = p.z - c.z
      for (let j = 1; j < cars.length; j++) {
        const q = cars[j],
          ox = q.x - c.x,
          oz = q.z - c.z
        const t = clamp((ox * dx + oz * dz) / (dx * dx + dz * dz), 0.14, 1)
        if (h * t < 1.73 && Math.hypot(ox - dx * t, oz - dz * t) < 2.19) value -= 9
      }
      if (value <= score) continue
      score = value
      cam.position.set(p.x, ground(p.x, p.z) + h, p.z)
      cam.setTarget(this.aim.set(c.x, c.y + (c.spec.shape === 'suv' ? 0.92 : 0.71), c.z))
      cam.rotation.z = -Math.sign(x * sign * z) * (won ? .04 : .008)
    }
    const aspect = innerWidth / innerHeight
    const range = Vector3.Distance(cam.position, this.aim)
    const [width, length] = dimensions[c.spec.shape]
    const span = Math.hypot(width * 2.05, length * 4.76)
    cam.fov = 2 * Math.atan(Math.max(3.15, (span * (won ? .89 : 1.1)) / Math.min(aspect, 1.93)) / range)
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
  position(cam: FreeCamera, c: Car, index: number, back: boolean, dt: number, _time: number, orbit: Orbit, pose: VehiclePose = c, dynamicFov = true, vibration = true, live = dynamicFov) {
    const aspect = innerWidth / innerHeight
    if (index === 4) {
      const p = offset({ x: pose.x, z: pose.z, yaw: orbit.orbit }, 0, -orbit.zoom)
      cam.position.set(p.x, pose.y + orbit.elevation, p.z)
      cam.setTarget(this.aim.set(pose.x, pose.y + (c.spec.shape === 'suv' ? 0.9 : 0.76), pose.z))
      const height = profiles[c.spec.shape].height
      const room = (Math.max(.325, .249 * height) + Math.max(0,orbit.elevation-1.4)*.045) / orbit.garageHeight
      const tangent = orbit.inspectMode ? Math.max(.49, .858 / aspect) : Math.max(room, .94 / aspect)
      cam.fov = 2 * Math.atan(tangent * .5)
      return
    }
    const velocity = c.groundSpeed,
      chase = index === 0
    const shape = c.spec.shape,
      [width, length] = dimensions[shape]
    const [eyeHeight, seatForward, panelHeight] = cameraHeights[shape]
    const k = 1 - Math.exp(-dt * 9)
    const drivingChase = chase && live && !back
    const filmChase = drivingChase && dynamicFov
    const intent = chaseIntent(filmChase ? velocity : 0, c.accel, c.nitroLevel)
    const error = angle(pose.yaw - this.heading)
    const track = error * (1 - damping(settings.follow * (filmChase ? intent.follow : 1), dt))
    this.heading = pose.yaw - (filmChase ? clamp(track, -intent.yawLag, intent.yawLag) : track)
    const ease = damping(4.8, dt)
    this.chaseTravel += ((filmChase ? intent.travel : 0) - this.chaseTravel) * ease
    this.chaseLift += ((filmChase ? intent.height : 0) - this.chaseLift) * ease
    this.chaseGaze += ((filmChase ? intent.gaze : 10) - this.chaseGaze) * ease
    this.height += (pose.y - this.height) * (1 - Math.exp(-dt * 16))
    this.speedFov += (velocityAperture(velocity, c.nitroLevel, c.accel, index === 1) - this.speedFov) * (1 - Math.exp(-dt * 5))
    this.lean += (clamp(pose.roll * 0.62, -0.047, 0.047) - this.lean) * k
    this.forward += (clamp(c.accel * 0.004, -0.05, 0.038) - this.forward) * k
    const yaw = (chase ? this.heading : pose.yaw) + (back ? Math.PI : 0)
    const anchor = { x: pose.x, z: pose.z, yaw }
    const retreat = back && !chase
    const driver = index === 1 && !retreat
    const x = driver ? -0.405 * width : 0
    const z = retreat
      ? 2.62 * length
      : chase
        ? -6.67 - settings.offset - (aspect < 0.9 ? 1.3 : 0) - (filmChase ? this.chaseTravel : this.forward * 5)
        : index === 1
          ? (seatForward + settings.seatDepth - this.forward * 0.44) * length
          : index === 2
            // On tall MPVs mount the camera in front of
            // the wiper pivots, also at minimum height and the widest FOV.
            ? (shape === 'volf' || shape === 'kaddy' ? profiles[shape].screen + 0.068 : shape === 'verto' ? profiles.verto.screen + 0.112 : 1.08) * length
            : 2.465 * length
    const recoil = this.recoil.sample(c, dt, vibration && live, back, chase)
    const pos = offset(anchor, x + (recoil?.lateral ?? 0), z + (recoil?.forward ?? 0))
    const high = retreat
      ? 1.32
      : chase
        ? 2.71 + settings.offset * 0.21 + settings.chaseHeight + (drivingChase ? -.23 : 0) + (filmChase ? this.chaseLift : 0)
        : index === 1
          ? eyeHeight + settings.seatHeight - c.build.height * 0.027 + this.forward * 0.36
          : index === 2
            ? panelHeight + settings.hoodHeight - c.build.height * 0.027
            : 0.49 + settings.bumperHeight
    const shake = vibration ? (recoil?.height ?? 0) + roadVibration(pose.x, pose.z, velocity, c.slip, driver) : 0
    const anglePitch = chase ? 0 : (-pose.pitch * z + pose.roll * x) * (back ? -0.4 : 0.74)
    const y = chase ? this.height : pose.y
    cam.position.set(pos.x, y + high + anglePitch + shake, pos.z)
    const gaze = chase ? (filmChase ? this.chaseGaze : 10) : retreat ? 18 : index === 1 ? 13 : index === 2 ? 20 : 26
    const look = offset(anchor, x, gaze)
    const target = chase
      ? 0.84 + (drivingChase ? -.12 : 0) + (filmChase ? (this.chaseGaze - 10) * .025 : 0) + ground(look.x, look.z) - ground(pose.x, pose.z)
      : retreat
        ? 0.82 + ground(look.x, look.z) - ground(pose.x, pose.z)
        : (index === 1 ? high - 1.54 : index === 2 ? 0.49 : 1.16) - pose.pitch * 9
    cam.setTarget(this.aim.set(look.x, pose.y + target, look.z))
    cam.rotation.z = driver ? this.lean : 0
    if (recoil) {
      cam.rotation.x += recoil.pitch
      cam.rotation.y += recoil.yaw
      cam.rotation.z += recoil.roll
    }
    const fov = retreat
      ? settings.fov + 3
      : [settings.fov, settings.cabinFov, settings.hoodFov, settings.bumperFov][index]
    cam.fov = (fov * Math.PI) / 180 + (dynamicFov ? this.speedFov : 0)
  }
}
