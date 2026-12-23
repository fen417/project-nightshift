import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { distance, ring, type Pose } from '../../shared/roads'
import { events, type Event } from '../../shared/race'
import type { Session } from '../../shared/session'
import type { Roam } from '../world/roam'
import { starts } from '../world/venues'
import {
  crewSize,
  gridFilm,
  gridPose,
  meetSite,
  seeFinish,
  type MeetMood,
  type MeetSite,
} from '../world/eventStaging'
import { MeetPeople } from './meetPeople'
export type StreetAccent = { mood: MeetMood; strength: number }
const reduceMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const sites = new WeakMap<Event, Map<'start' | 'finish', MeetSite | undefined>>()
function siteOf(e: Event, finish: boolean) {
  let pair = sites.get(e)
  if (!pair) sites.set(e, (pair = new Map()))
  const k = finish ? 'finish' : 'start'
  if (!pair.has(k)) {
    const p = (e.route ?? ring).at(e.start + (finish ? e.length : 0))
    pair.set(k, meetSite(p, e, Math.max(0, events.indexOf(e)) * 2 + (finish ? 1 : 0)))
  }
  return pair.get(k)
}
// One streamed gathering for the current camera, not a crowd at every event.
// The session is bound only for local play. No spectators, clocks, transforms
// or input are appended to Session.cars, Rapier, the replay tape or the protocol.
export class CityStage {
  private s?: Session
  private repeated = false
  private skipped = false
  private previousEvent?: Event
  private roster?: MeetPeople
  private aim = Vector3.Zero()
  private reduced = false
  private lastScan = -Infinity
  private lastCar?: Pose
  private nearby?: Event
  private arrival?: Event
  private lastMood?: MeetMood
  private accent?: StreetAccent
  private lastAccent = -Infinity
  private shot?: ReturnType<typeof gridFilm>
  get gridShot() {
    return !!this.shot
  }
  get mood() {
    return this.lastMood
  }
  bind(s: Session, arrival?: Event) {
    this.arrival = arrival
    this.s = s
    this.repeated = this.previousEvent === s.event
    this.reduced = reduceMotion()
    if (s.event) this.previousEvent = s.event
    this.sampleClock()
  }
  reset() {
    this.s = undefined
    this.skipped = false
    this.shot = undefined
    this.lastMood = undefined
    this.lastCar = this.nearby = this.arrival = undefined
    this.lastScan = this.lastAccent = -Infinity
    this.accent = undefined
    this.roster?.dispose()
    this.roster = undefined
  }
  sampleClock() {
    this.shot =
      this.s?.run && !this.reduced ? gridFilm(this.s.countdown, this.repeated, this.skipped) : undefined
  }
  skip() {
    if (!this.gridShot) return false
    this.skipped = true
    this.shot = undefined
    return true
  }
  look(cam: FreeCamera, aspect: number) {
    const s = this.s
    if (!s?.event || !this.shot) return
    const pose = gridPose(s.cars.slice(0, s.runs.length), s.event, this.shot, aspect)
    cam.position.set(pose.eye[0], pose.eye[1], pose.eye[2])
    cam.setTarget(this.aim.set(pose.aim[0], pose.aim[1], pose.aim[2]))
    cam.fov = pose.fov
    cam.rotation.z = 0
  }
  takeAccent() {
    const a = this.accent
    this.accent = undefined
    return a
  }
  update(
    scene: Scene,
    mat: ShaderMaterial,
    grade: number,
    t: number,
    dt: number,
    roam: Roam | undefined,
    hidden: boolean,
  ) {
    const s = this.s
    if (!s || hidden) {
      this.roster?.visible(false)
      return
    }
    if (!crewSize(grade)) {
      if (this.roster) {
        this.roster.dispose()
        this.roster = undefined
      }
      this.lastMood = undefined
      this.accent = undefined
      return
    }
    const c = s.player
    let event = s.event,
      finish = false
    if (event && s.run) {
      const r = s.run,
        origin = (event.route ?? ring).at(event.start),
        end = (event.route ?? ring).at(event.start + event.length)
      // The lap finish can sit on the same block as its grid. Change the
      // reaction, not the venue at every lap boundary.
      finish =
        (r.done || r.progress > event.length * 0.55) &&
        distance(c, end) < 125 &&
        (!r.failed || distance(c, end) < 34)
      if (!finish && distance(c, origin) > 125) event = undefined
    } else if (roam) {
      if (t - this.lastScan > 0.39 || !this.lastCar || distance(this.lastCar, c) > 35) {
        this.lastScan = t
        this.lastCar = { x: c.x, z: c.z, yaw: c.yaw }
        let closest = 118
        this.nearby = undefined
        for (const p of starts) {
          const d = distance(p.point, c)
          if (d < closest && roam.career.open(p.id)) {
            this.nearby = events[p.id]
            closest = d
          }
        }
      }
      event = this.nearby
      if (this.arrival) {
        const end = (this.arrival.route ?? ring).at(this.arrival.start + this.arrival.length)
        if (distance(c, end) < 125) {
          event = this.arrival
          finish = true
        } else this.arrival = undefined
      }
    }
    const site = event && siteOf(event, finish),
      near = site ? distance(c, site.p) : Infinity
    if (!site || near > 128) {
      this.roster?.visible(false)
      this.lastMood = undefined
      this.accent = undefined
      return
    }
    if (this.roster?.site !== site || this.roster.grade !== grade) {
      this.roster?.dispose()
      this.roster = new MeetPeople(scene, mat, site, grade)
      this.lastMood = undefined
    }
    const pat = s.pursuit?.units.find(
      (u) => u.duty !== 'reserve' && u.duty !== 'wreck' && distance(u.car, site.p) < (u.siren ? 115 : 42),
    )
    const mood: MeetMood = pat
      ? pat.siren
        ? 'scatter'
        : 'watch'
      : s.event
        ? finish && s.run?.done
          ? seeFinish(s.run.position === 1, s.run.failed)
          : finish
            ? 'finish'
            : s.countdown > 0
              ? 'film'
              : s.time < 4.1
                ? 'launch'
                : 'film'
        : this.arrival && s.time < 7
          ? 'finish'
          : near < 34 && Math.abs(c.speed) > 8
            ? 'film'
            : 'talk'
    if (mood !== this.lastMood && near < 72 && t - this.lastAccent > 2.1) {
      this.accent = { mood, strength: Math.min(1, Math.max(0, 1 - near / 72)) }
      this.lastAccent = t
    }
    this.lastMood = mood
    this.roster.visible(true)
    this.roster.pose(mood, t, c, dt, this.reduced)
  }
}
