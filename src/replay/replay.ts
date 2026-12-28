import { Session } from '../../shared/session'
import { clamp } from '../../shared/roads'
import { clock, icon, pad } from '../ui/icons'
import type { Sound } from '../audio'
import { settings } from '../settings'
import type { View } from '../rendering/view'
import { Tape } from './tape'
import { Clip } from './clip'
import './replay.css'

const angles = ['Телекамера', 'Погоня', 'Спереди', 'С высоты', 'Салон', 'Капот', 'Бампер', 'Режиссёр']
const cameraPlan = [3, 1, 0, 2, 4, 3, 6, 0, 5, 1, 4, 2, 0, 1, 5]
// Cuts use source time, so scrubbing, slow motion and display frame rate
// always select the same shot. Keep a complete shot through the finish.
function directedShot(time: number, duration: number) {
  const shots = Math.max(1, Math.round(duration / 2.9))
  const slot = Math.floor((time * shots) / duration)
  if (slot >= shots - 1) return 1
  return cameraPlan[slot % cameraPlan.length]
}
const rates = [1, 2, 0.25, 0.5]
const mark = (n: number) => Math.round(n * 10000) / 100 + '%'

export class Replay {
  private clip: Clip
  private scene: Session
  private position: number
  private rate = 0
  private playing = true
  private cut = true
  private shot = angles.length - 1
  private originalCamera: number
  private previousReset = 0
  private originalLook: boolean
  private originalTime: number
  private scrub: HTMLInputElement
  private splits: number[]
  constructor(
    private ui: HTMLElement,
    private view: View,
    private finished: Session,
    private tape: Tape,
    private audio: Sound | undefined,
    private still: () => void,
    canvas: HTMLCanvasElement,
    message: (s: string) => void,
  ) {
    this.scene = new Session(
      structuredClone(finished.player.build),
      finished.player.mode,
      finished.weather.mode,
      finished.event,
      false,
      undefined,
      finished.options,
    )
    this.scene.countdown = 0
    view.replayPolice(this.scene.racePolice, this.scene.raceScenery)
    this.originalCamera = view.cameraIndex
    this.originalLook = view.look
    this.originalTime = view.clock
    this.position = tape.first
    this.splits = finished.mountain?.phase === 2
      ? [...finished.mountain.firstSplits, ...finished.run!.splits.map(t=>t+finished.mountain!.firstTime)]
      : finished.run!.splits.slice()
    const { first, end } = tape
    const bins = tape.graph(Math.min(tape.size, 512))
    const top = Math.max(1, ...bins)
    const path = bins.map((n, i) => i + ',' + (44 - (n / top) * 40).toFixed(1)).join(' ')
    const gates = this.splits
      .filter((t) => t > first && t < end)
      .map((t) => '<i style="left:' + mark((t - first) / (end - first)) + '"></i>')
      .join('')
    const control = (id: string, label: string, body: string) =>
      '<button data-act="film.' +
      id +
      '" title="' +
      label +
      '" aria-label="' +
      label +
      '">' +
      body +
      '</button>'
    ui.innerHTML = `<section class="replay">
    <div class="take"><div><span>ПОВТОР</span><strong>${finished.event!.title}</strong></div>
      <nav>
        <button data-act="photomode" title="Фоторежим">${icon('photo')}<span>Фоторежим</span></button>
        ${control('video', 'Записать до 90 секунд повтора (V)', icon('video') + '<span>Видео</span>')}
        ${control('exit', 'К результатам (Esc)', icon('back') + ' Итоги')}
      </nav></div>
    <div class="deck">
      <div class="readout"><b id="film-speed"></b><span id="film-gear"></span><span id="film-gate"></span>
        <output id="film-clock"></output><time>/ ${clock(end)}</time></div>
      <div class="record">
        <svg preserveAspectRatio="none" viewBox="0 0 ${bins.length - 1} 46" aria-hidden="true">
          <polygon points="0,46 ${path} ${bins.length - 1},46"/><polyline points="${path}"/>
        </svg>
        <div class="markers">${gates}</div><div class="played"></div>
        <input type="range" aria-label="Время повтора" min="${first}" max="${end}" step="0.01" value="${first}">
      </div>
      <div class="film-controls">
        ${control('toggle', 'Пауза или воспроизведение (Пробел)', icon('pause'))}
        ${control('back', 'На пять секунд назад (←)', '−5 с')}${control('next', 'На пять секунд вперёд (→)', '+5 с')}
        ${control('rate', 'Скорость повтора (X)', '1×')}
        ${control('angle', 'Сменить камеру (C)', icon('car') + '<span>' + angles[this.shot] + '</span>')}
        ${control('photo', 'Сохранить кадр PNG', icon('photo') + '<span>Снимок</span>')}
      </div>
    </div></section>`
    this.clip = new Clip(canvas, this.audio, message, this.button('video'))
    this.scrub = ui.querySelector('input')!
    this.scrub.oninput = () => {
      this.pause()
      this.seek(this.scrub.valueAsNumber)
    }
    view.look = false
    this.frame(0)
    this.audio?.resume()
  }
  private button(name: string) {
    return this.ui.querySelector<HTMLButtonElement>('[data-act="film.' + name + '"]')!
  }
  private seek(t: number) {
    this.position = clamp(t, this.tape.first, this.tape.end)
    this.cut = true
  }
  forPhoto() {
    if (this.clip.active) return
    this.pause()
    this.frame(0)
    return this.scene
  }
  pause() {
    this.clip.stop()
    if (!this.playing) return
    this.playing = false
    this.button('toggle').innerHTML = icon('play')
    this.audio?.silence()
  }
  command(id: string) {
    if (id === 'toggle') {
      if (this.playing) this.pause()
      else {
        if (this.position >= this.tape.end - 0.001) this.seek(this.tape.first)
        this.button('toggle').innerHTML = icon('pause')
        this.playing = true
        this.audio?.resume()
      }
    } else if (id === 'back' || id === 'next') this.seek(this.position + (id === 'back' ? -5 : 5))
    else if (id === 'rate') {
      this.rate = (this.rate + 1) % rates.length
      this.button(id).textContent = rates[this.rate].toLocaleString('ru-RU') + '×'
    } else if (id === 'angle') {
      this.shot = (this.shot + 1) % angles.length
      this.button(id).querySelector('span')!.textContent = angles[this.shot]
      this.view.snap(this.scene.player)
    } else if (id === 'video') {
      if (this.clip.active) this.clip.stop()
      else if (this.clip.start() && !this.playing) this.command('toggle')
    } else if (id === 'photo') {
      this.pause()
      this.still()
    }
  }
  frame(delta: number) {
    const s = this.scene,
      c = s.player,
      v = this.view
    const dt = this.playing ? Math.min(this.tape.end - this.position, delta * rates[this.rate]) : 0
    this.position += dt
    const input = this.tape.read(this.position, s)
    const r = s.run!
    r.gate = this.splits.filter((t) => t <= this.position + 0.000001).length
    const shot =
      this.shot === angles.length - 1
        ? directedShot(this.position - this.tape.first, this.tape.end - this.tape.first)
        : this.shot
    v.cameraIndex = [0, 0, 0, 0, 1, 2, 3][shot]
    if (this.cut || this.previousReset !== r.resets) {
      this.cut = false
      this.previousReset = r.resets
      v.cutTo(c, s.weather)
      this.audio?.seek(c)
    }
    // Replay effects run on tape time. The live world stays paused throughout.
    const timestamp = Math.max(0, this.originalTime - this.tape.end) + this.position
    if (this.playing) v.radio = this.audio?.playlist.title ?? ''
    v.render(dt, s.cars, s.weather, r, false, s.time, undefined, { shot, timestamp })
    if (this.playing)
      this.audio?.update(c, s.cars, s.weather, input.gas, shot === 4, 0, {
        run: r,
        racePolice: s.racePolice,
        scenery: s.raceScenery,
        wiper: settings.windscreen ? v.vehicles[0]?.screen?.motor : undefined,
        clock: timestamp,
        reverse: input.brake,
        hand: input.hand,
      })
    if (this.position >= this.tape.end) this.pause()
    this.scrub.value = String(this.position)
    this.scrub.parentElement!.style.setProperty(
      '--at',
      mark((this.position - this.tape.first) / (this.tape.end - this.tape.first)),
    )
    this.ui.querySelector('#film-speed')!.textContent = Math.round(c.groundSpeed * 3.6) + ' км/ч'
    this.ui.querySelector('#film-gear')!.textContent = c.gear < 0 ? 'R' : c.gear + ' передача'
    this.ui.querySelector('#film-gate')!.textContent = r.event.kind === 'checkpoint'
      ? 'КТ ' + pad(r.gate) + ' / ' + pad(r.gates.length)
      : Math.max(0, Math.floor(r.progress * 100 / r.event.length)) + '% трассы'
    this.ui.querySelector('#film-clock')!.textContent = clock(this.position)
  }
  close() {
    this.pause()
    this.view.cameraIndex = this.originalCamera
    this.view.look = this.originalLook
    this.view.replayPolice(this.finished.racePolice, this.finished.raceScenery)
    this.view.endReplay(this.originalTime)
    this.scene.dispose()
  }
}
