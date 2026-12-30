import { policeRecord } from './policeCareer'
import type { WarmStage } from './multiplayer/gridWarmup'
import { PhotoMode } from './photo'
import { Tape } from './replay/tape'
import { Replay } from './replay/replay'
import type { Link } from './client'
import { View, cameraNames } from './rendering/view'
import { DriveFrameQueue } from './rendering/renderBudget'
import { Pursuit } from '../shared/police/pursuit'
import { Session } from '../shared/session'
import type { Lobby } from '../shared/network'
import { Spectator, outOfRace } from './multiplayer/spectator'
import { idle, step, type Input } from '../shared/physics'
import { settings } from './settings'
import { Controls } from './input'
import { Sound } from './audio'
import { Dispatcher } from './audio/dispatch'
import { HUD } from './ui/hud'
import { nowPlaying } from './ui/nowPlaying'
import { tune, type Build } from '../shared/catalog'
import { events, finale, type Event } from '../shared/race'
import type { Profile } from './career'
import type { Pose } from '../shared/roads'
import type { Roam } from './world/roam'
const drivePadButtons = [3, 1, 9, 8, 5, 12] as const
export class Game {
  view: View
  controls = new Controls()
  link?: Link
  private watcher?: Spectator
  session?: Session
  audio?: Sound
  private subtitles?: Dispatcher
  hud?: HUD
  private _state: 'driving' | 'garage' | 'stopped' | 'pause' = 'stopped'
  get state() { return this._state }
  set state(next: typeof this._state) {
    if (this._state === next) return
    this._state = next
    this.syncDriveClock()
    this.gameplayChanged?.(next === 'driving')
  }
  private platformPaused = false
  private freshAudio = false
  private preparedQualityRevision = -1
  get needsQualityResume() {
    return this.state === 'pause' && !!this.session && !this.link &&
      (this.preparedQualityRevision !== this.view.qualityRevision || !this.view.roadMatchesWeather(this.session.weather))
  }
  async warmQualityResume(current = () => true) {
    const s = this.session, revision = this.view.qualityRevision
    const valid = () => current() && !!s && s === this.session && this.state === 'pause' &&
      !this.link && !this.platformPaused && revision === this.view.qualityRevision
    if (!s || !this.needsQualityResume || !valid()) return false
    if (!await this.view.prepareQualityResume(s, this.roam, valid) || !valid()) return false
    this.preparedQualityRevision = revision
    return true
  }
  /** Freeze only this client. A live room keeps its authority and seat.
   * Do not change the player's own pause/menu state or accumulate hidden dt. */
  platformPause(paused: boolean) {
    if (paused === this.platformPaused) return
    this.platformPaused = paused
    this.previous = performance.now()
    this.acc = 0
    this.syncDriveClock()
    this.controls.clear()
    this.photo?.clear()
    if (paused) {
      this.link?.neutral()
      this.film?.pause()
      this.audio?.silence()
    } else if (this.state === 'driving' && !this.muted) {
      this.sound()
      if (this.freshAudio) this.audio?.start()
      this.freshAudio = false
    }
  }
  // Decode only the driver's engine while the scene loads. This is never
  // a condition for joining the grid or leaving a loading screen.
  private prepareSound(s: Session) {
    if (this.muted || this.platformPaused) return
    try {
      if (!this.audio) {
        this.audio = new Sound((title) => nowPlaying(this.ui, title))
        this.audio.silence()
      }
      this.audio.motor.prepare(s.player.spec.shape)
    } catch {
      // A user gesture at the start can retry a blocked AudioContext.
    }
  }
  private beginSound() {
    if (this.platformPaused) {
      this.freshAudio = true
      return
    }
    if (!this.muted) this.sound()
    this.audio?.start()
    this.freshAudio = false
  }
  previous = 0
  acc = 0
  private driveClock?: number
  private driveQueue?: DriveFrameQueue
  private simulatedAt = 0
  // WSS has a separate authority. Keep local input, prediction and outgoing
  // packets current while the GPU is busy with the previous frame. The draw
  // loop also drains any due steps, always from this same timestamp.
  private syncDriveClock() {
    window.clearInterval(this.driveClock)
    this.driveClock = undefined
    this.driveQueue?.clear()
    this.driveQueue = undefined
    this.controls.onDriveChange = undefined
    if (this.state !== 'driving' || this.platformPaused || !this.link || this.link.direct) return
    if (this.view.paceOnlineFrames) {
      const gl = this.canvas.getContext('webgl2')
      if (gl) this.driveQueue = new DriveFrameQueue(gl)
    }
    this.controls.onDriveChange = (input) => this.link?.driveEdge(input)
    this.simulatedAt = performance.now()
    this.driveClock = window.setInterval(() => {
      const s = this.session
      if (!s || this.driveClock === undefined || this.watching || this.watcher?.active) return
      const now = performance.now()
      if (this.acc + (now - this.simulatedAt) * 0.001 < step) return
      this.advance(s, this.controls.sample(!!s.run?.drag), now, 0)
    }, step * 1000)
  }
  private advance(s: Session, tickInput: Input, now: number, dt: number) {
    if (this.driveClock !== undefined) {
      dt = Math.min(0.25, Math.max(0, (now - this.simulatedAt) * 0.001))
      this.simulatedAt = now
    }
    const clockScale = s.pursuit?.cut ? 0.435 : 1
    this.acc += dt * clockScale
    while (this.acc >= step) {
      const tail = this.acc < 2 * step
      if (tail) this.view.capture(s.cars)
      const end = now - (this.acc - step) * 1000 / clockScale
      const fixedInput = this.watcher?.active
        ? tickInput
        : this.controls.steeringTick(tickInput, now - this.acc * 1000 / clockScale, end)
      if (this.link) this.link.predict(fixedInput, tail, end)
      else {
        s.tick(fixedInput)
        this.tape?.record(s, fixedInput)
      }
      this.acc -= step
      // Consume a released tap once, even on a multi-step frame.
      if (!this.watcher?.active && this.controls.consumed() && this.acc >= step)
        tickInput = this.controls.sample(!!s.run?.drag)
    }
  }
  private tape?: Tape
  film?: Replay
  photo?: PhotoMode
  private beforePhoto: Game['state'] = 'stopped'
  openPhoto() {
    if (this.photo || !this.session || this.link || this.state === 'stopped') return false
    const world = this.film ? this.film.forPhoto() : this.session
    if (!world) {
      this.toast('Сначала остановите запись повтора')
      return false
    }
    this.beforePhoto = this.state
    this.toast('')
    this.suspend()
    this.photo = new PhotoMode(this.ui, this.view, world, this.beforePhoto === 'garage', this.toast)
    this.previous = performance.now()
    return true
  }
  closePhoto() {
    if (!this.photo || !this.session) return
    this.photo.close()
    this.photo = undefined
    this.state = this.beforePhoto
    this.controls.clear()
    this.previous = performance.now()
    if (this.state === 'driving' && !this.muted) this.sound()
    if (this.state === 'pause' && !this.film) {
      const s = this.session
      this.view.render(0, s.cars, s.weather, s.run, false, s.time, this.roam?.gps.guide, undefined, this.roam)
    }
  }
  get replayable() {
    return (
      !!this.tape &&
      this.tape.end - this.tape.first > 0.4 &&
      this.session?.run?.done === true &&
      Math.abs(this.session.time - this.tape.end) < 0.02
    )
  }
  startFilm() {
    if (!this.replayable || this.film || this.state !== 'pause') return false
    this.film = new Replay(
      this.ui,
      this.view,
      this.session!,
      this.tape!,
      this.muted ? undefined : this.audio,
      () => this.snapshot(),
      this.canvas,
      this.toast,
    )
    this.previous = performance.now()
    return true
  }
  stopFilm() {
    if (!this.film) return
    this.film.close()
    this.film = undefined
    const s = this.session!
    this.view.cutTo(s.player, s.weather)
    this.view.render(0, s.cars, s.weather, s.run)
  }
  muted = false
  roam?: Roam
  private profile?: Profile
  private initialDistance = 0
  private previousModel = ''
  constructor(
    public ui: HTMLElement,
    public canvas: HTMLCanvasElement,
    public complete: (s: Session) => void,
    public pause: () => void,
    public toast: (s: string) => void,
    private command: (act: string) => void,
    private gameplayChanged?: (playing: boolean) => void,
  ) {
    this.view = new View(canvas)
    this.view.engine.runRenderLoop(this.frame)
    const fingers = new Map<number, { x: number; y: number }>()
    const gap = () => {
      const [a, b] = Array.from(fingers.values())
      return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
    }
    canvas.onpointerdown = (e) => {
      if (this.state !== 'garage') return
      canvas.setPointerCapture(e.pointerId)
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }
    canvas.onpointerup =
      canvas.onpointercancel =
      canvas.onlostpointercapture =
        (e) => {
          fingers.delete(e.pointerId)
        }
    canvas.onpointermove = (e) => {
      const old = fingers.get(e.pointerId)
      if (!old || this.state !== 'garage') return
      const previous = fingers.size >= 2 ? gap() : 0
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (previous) this.view.zoomGarage(previous / gap())
      else this.view.dragGarage(e.clientX - old.x, e.clientY - old.y)
    }
    canvas.onwheel = (e) => {
      if (this.state !== 'garage') return
      e.preventDefault()
      this.view.zoomGarage(Math.exp(e.deltaY * 0.0011))
    }
  }
  snapshot() {
    if (this.state !== 'garage' && !this.film) return
    this.view.scene.onAfterRenderObservable.addOnce(() => {
      this.canvas.toBlob((blob) => {
        if (!blob) return this.toast('Не удалось получить снимок')
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'nightshift-' + Date.now() + '.png'
        a.click()
        window.setTimeout(() => URL.revokeObjectURL(a.href), 1500)
      })
    })
  }
  async start(build: Build, event?: Event, garage = false, profile?: Profile, roam?: Roam, spawn?: Pose, hotRun = false) {
    const arrival = roam && spawn && this.session?.run?.done ? this.session : undefined
    this.stop()
    this.profile = profile
    this.roam = roam
    this.initialDistance = profile?.distance ?? 0
    const s = (this.session = new Session(
      build,
      settings.mode,
      settings.weather,
      event,
      !garage && !event,
      spawn,
      { difficulty: settings.difficulty, hotRun,
        ...(event && !hotRun ? { racePoliceSeed: Math.floor(Math.random() * 0x100000000) } : {}) },
    ))
    if (garage) {
      // Car.reset samples the slope at the course start. The workshop
      // floor is level and its four wheel carriers are at rest.
      s.player.pitch = s.player.roll = 0
    }
    if (arrival) {
      s.weather = arrival.weather
      s.weatherStart = arrival.time
    }
    if (roam && s.traffic) {
      roam.pursuit = s.pursuit = new Pursuit(s.player, s.traffic, roam.career.p.wanted)
      s.cars.push(...s.pursuit.cars)
    }
    this.canvas.hidden = false
    this.view.quality()
    this.view.resize()
    this.view.inspect(false)
    this.view.use(s.cars, garage, s.pursuit ?? s.racePolice, s.runs.length, s)
    if (!garage) this.prepareSound(s)
    await this.view.prepare(s.cars, s.weather, s.run, garage, () => this.session === s)
    if (this.session !== s) return
    this.preparedQualityRevision = this.view.qualityRevision
    if (!garage) this.view.cityStage.bind(s,arrival?.hotRun ? undefined : arrival?.event)
    if (event && !garage && !s.hotRun) this.tape = new Tape(s)
    this.previousModel = JSON.stringify({ ...build, plate: '', graphics: !!build.graphics?.length })
    if (garage) {
      this.state = 'garage'
      return
    }
    this.roam?.update(s.player, 0, false, s.distance)
    this.hud = new HUD(
      this.ui,
      s,
      event ? profile?.sections[event.crown && event.area === 3 ? finale : events.indexOf(event)] : undefined,
      this.roam,
      false,
      profile?.name,
      undefined,
      profile && policeRecord(profile, build.id).heat,
    )
    this.state = 'driving'
    this.beginSound()
    this.previous = performance.now()
  }
  preview(b: Build) {
    if (this.state !== 'garage' || !this.session) return
    this.session.player.build = b
    this.session.player.spec = tune(b)
    const key = JSON.stringify({ ...b, plate: '', graphics: !!b.graphics?.length })
    if (key === this.previousModel) {
      this.view.registration(this.session.cars)
      this.view.vehicles[0]?.prints?.paint(b)
      return
    }
    this.previousModel = key
    this.view.use(this.session.cars, true)
  }
  sound() {
    if (this.platformPaused) return
    try {
      this.audio ??= new Sound((title) => nowPlaying(this.ui, title))
      this.audio.resume()
    } catch {
      this.toast('Звук недоступен')
    }
  }
  async prepareOnline(
    s: Session,
    link: Link,
    current: () => boolean,
    stage: (phase: WarmStage, done?: number, total?: number) => void,
  ) {
    this.stop()
    this.session = s
    this.link = link
    this.canvas.hidden = false
    this.view.quality()
    this.view.resize()
    this.view.inspect(false)
    this.view.use(s.cars, false, s.racePolice, s.runs.length, s)
    this.prepareSound(s)
    return this.view.prepareGrid(s.cars, s.weather, s.run!, () => current() && this.session === s, stage)
  }
  driveOnline(s: Session, link: Link, lobby: Lobby) {
    if (this.session !== s || this.link !== link || link.closed || link.loading) return false
    this.controls.clear()
    this.acc = 0
    this.watcher = new Spectator(lobby, link.order)
    this.hud = new HUD(this.ui, s, undefined, undefined, true, undefined, this.watcher.seats.map(seat => seat.label))
    this.state = 'driving'
    this.previous = performance.now()
    if (!this.muted) this.beginSound()
    return true
  }
  stop(keepRoom = false) {
    this.view.cityStage.reset()
    this.photo?.close()
    this.photo = undefined
    this.film?.close()
    this.film = undefined
    this.tape = undefined
    this.watcher = undefined
    if (!keepRoom) this.link?.leave()
    this.link = undefined
    this.controls.clear()
    this.state = 'stopped'
    this.session?.dispose()
    this.session = undefined
    this.profile = undefined
    this.roam = undefined
    this.subtitles = undefined
    this.audio?.silence()
    this.freshAudio = false
    this.acc = 0
  }
  suspend(finish = false) {
    // The room authority is independent of this local overlay. Release held input, not the seat.
    this.link?.neutral()
    this.state = 'pause'
    this.session?.player.turnSignal?.reset()
    this.controls.clear()
    if (finish && !this.muted && !this.platformPaused) {
      const r = this.session!.run!
      this.audio?.finishCue(this.session!.hotRun ? this.session!.hotRun.phase === 'safe' : !r.failed && r.position === 1, !this.session!.hotRun && !r.failed && this.view.cityStage.mood === 'finish')
    } else this.audio?.silence()
  }
  finishFrame() {
    const s = this.session
    if (this.state !== 'pause' || !s?.run?.done || this.link || this.film) return
    this.view.render(0, s.cars, s.weather, s.run, false, s.time, undefined, {
      shot: -1,
      timestamp: this.view.clock,
    })
  }
  resume() {
    if (!this.session) return
    this.controls.clear()
    const pad = this.controls.gamepad()
    drivePadButtons.forEach((button, i) => {
      this.controls.padActions[i] = !!pad?.buttons[button]?.pressed
    })
    this.hud = new HUD(
      this.ui,
      this.session,
      this.session.event ? this.profile?.sections[this.session.event.crown && this.session.event.area === 3 ? finale : events.indexOf(this.session.event)] : undefined,
      this.roam,
      !!this.link,
      this.profile?.name,
      this.watcher?.seats.map(seat => seat.label),
      this.profile && policeRecord(this.profile, this.session.player.build.id).heat,
    )
    this.watcher?.pad(pad, true)
    this.state = 'driving'
    if (!this.muted) this.sound()
    this.previous = performance.now()
  }
  get watching() {
    return !!this.link && outOfRace(this.session?.run)
  }
  cycleSpectator(dir: -1 | 1) {
    if (this.state === 'driving' && this.watching && !this.link?.reconnecting)
      this.watcher?.cycle(this.session!.runs, dir)
  }
  camera() {
    if (this.watching) return
    this.view.cameraIndex = (this.view.cameraIndex + 1) % 4
    this.toast(cameraNames[this.view.cameraIndex])
  }
  reset() {
    if (this.watching) return
    if (this.link) {
      this.link.pending = true
      return
    }
    if (this.roam?.pursuit?.active || (this.session?.hotRun && this.session.hotRun.phase !== 'grid')) {
      this.toast('Возврат на дорогу недоступен в погоне')
      return
    }
    if (this.roam?.delivery) this.roam.cancel('Заказ прерван из-за возврата на дорогу')
    this.session?.reset()
    if (this.session) this.view.snap(this.session.player)
  }
  private frame = () => {
    if (this.platformPaused) return
    const s = this.session
    if (this.photo) {
      const now = performance.now()
      this.photo.frame(Math.max(0, (now - this.previous) * 0.001))
      this.previous = now
      return
    }
    if (this.film) {
      const now = performance.now()
      this.film.frame(Math.min(0.1, Math.max(0, (now - this.previous) / 1000)))
      this.previous = now
      return
    }
    if (!s || this.state === 'pause' || this.state === 'stopped') return
    const now = performance.now(),
      // Keep a bounded 25-tick catch-up window for low FPS and short stalls.
      dt = Math.min(0.25, Math.max(0, (now - this.previous) * 0.001))
    // The fixed-step clock continues to process input between GPU frames.
    // Keep the elapsed time for the next frame we actually submit.
    if (this.driveQueue && !this.driveQueue.ready(now)) return
    this.previous = now
    const garage = this.state === 'garage'
    if (!garage) {
      const pad = this.controls.gamepad()
      const watcher = this.watcher
      if (watcher && this.watching) {
        const entering = !watcher.active
        watcher.update(s.runs)
        if (entering) {
          this.controls.clear()
          this.link!.pending = false
        }
        const move = watcher.pad(pad, entering)
        if (move) this.cycleSpectator(move)
      }
      if (pad) {
        const actions = [
          () => this.camera(),
          () => this.reset(),
          () => this.pause(),
          () => this.command('map'),
          () => this.command('use'),
          () => this.command('phone'),
        ]
        drivePadButtons.forEach((j, i) => {
          const b = !!pad.buttons[j]?.pressed
          const available = watcher?.active ? j === 9 : !(s.run?.drag && j === 5)
          if (available && b && !this.controls.padActions[i]) actions[i]()
          this.controls.padActions[i] = b
        })
      }
      if (this.state !== 'driving' || !this.session) return
      const input = watcher?.active ? idle : this.controls.sample(!!s.run?.drag)
      // The simulated fall and collisions advance on the same slowed clock.
      // Steering stays live. The rig is restored immediately on skip.
      if (input.hand) this.view.cityStage.skip()
      if (s.pursuit?.cut && input.hand) s.pursuit.skip()
      this.advance(s, input, now, dt)
      if (this.profile && !this.link) {
        this.profile.distance = this.initialDistance + s.distance
        this.profile.topSpeed = Math.max(this.profile.topSpeed, Math.round(s.peak))
      }
      this.roam?.update(s.player, s.time, false, s.distance)
      if (
        this.roam?.phone?.tick(s.time, !s.pursuit?.active && !s.pursuit?.cut && !this.roam.delivery) &&
        !this.muted
      ) {
        this.audio?.message()
      }
      this.view.look = !watcher?.active && this.controls.active('look')
      if ((this.muted || !this.audio) && s.pursuit) (this.subtitles ??= new Dispatcher()).captions(s.pursuit)
      this.view.cityStage.sampleClock()
      this.hud?.update(s, this.view, this.link, now, watcher)
      if (this.link?.reconnecting && !watcher?.active) {
        this.hud!.el('signal').textContent = 'ПЕРЕПОДКЛЮЧЕНИЕ…'
        this.hud!.el('signal').classList.add('wrong')
      }
      if (!this.muted)
        this.audio?.update(
          watcher?.active && watcher.target > 0 ? s.cars[watcher.target] : s.player,
          s.cars,
          s.weather,
          input.gas,
          !watcher?.active && this.view.cameraIndex === 1 && !this.view.look,
          s.countdown,
          {
            run: watcher?.active ? undefined : s.run,
            pursuit: s.pursuit,
            racePolice: s.racePolice,
            scenery: s.raceScenery,
            wiper: !watcher?.active && settings.windscreen ? this.view.vehicles[0]?.screen?.motor : undefined,
            clock: this.view.clock,
            streetAccent: this.view.cityStage.takeAccent(),
            reverse: input.brake,
            hand: input.hand,
          },
        )
      if (!this.link && s.complete) {
        this.suspend(true)
        this.complete(s)
        return
      }
    }
    this.view.radio = !this.muted && !garage ? (this.audio?.playlist.title ?? '') : ''
    this.view.render(
      dt,
      s.cars,
      s.weather,
      this.watcher?.active ? s.runs[this.watcher.target] : s.hotRun?.postFinish ? undefined : s.run,
      garage,
      s.time,
      s.hotRun?.gps.guide ?? this.roam?.gps.guide,
      undefined,
      this.roam,
      garage ? undefined : this.acc / step,
      this.watcher?.active ? Math.max(0, this.watcher.target) : undefined,
      this.driveClock !== undefined && !this.watcher?.active,
    )
    this.driveQueue?.submitted(now)
    if (!garage && (this.roam || s.hotRun)) this.hud?.locate(s, this.view)
  }
  dispose() {
    this.stop()
    this.audio?.dispose()
    this.view.dispose()
  }
}
