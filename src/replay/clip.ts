import type { Sound } from '../audio'

// Tap only this game's render canvas and post-limiter audio. There is no
// screen capture, microphone permission or upload. Keep exports bounded
// even in a background tab or if the user repeatedly seeks backwards.
const seconds = 90
const maxBytes = 128 * 1024 * 1024
const mime = (audio: boolean) => {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return
  return [
    'video/mp4;codecs=avc1.42E02A' + (audio ? ',mp4a.40.2' : ''),
    'video/webm;codecs=vp8' + (audio ? ',opus' : ''),
    'video/webm',
    'video/mp4',
  ].find((format) => MediaRecorder.isTypeSupported(format))
}

export class Clip {
  private format?: string
  private recorder?: MediaRecorder
  private timer = 0
  private last = 0
  constructor(
    private canvas: HTMLCanvasElement,
    private sound: Sound | undefined,
    private message: (text: string) => void,
    private button: HTMLButtonElement,
  ) {
    this.format = mime(!!sound)
    if (!this.format) this.button.hidden = true
  }
  get active() {
    return !!this.recorder
  }
  private label(n: number) {
    const digits = (t: number) => String(t).padStart(2, '0')
    const text = this.button.querySelector('span')!
    text.textContent = this.active ? digits(Math.floor(n / 60)) + ':' + digits(n % 60) : 'Видео'
    this.button.classList.toggle('recording', this.active)
    this.button.setAttribute('aria-pressed', String(this.active))
    this.button.title = this.active ? 'Остановить и сохранить видео (V)' : 'Записать до 90 секунд повтора (V)'
    this.button.setAttribute('aria-label', this.button.title)
  }
  start() {
    if (this.active || !this.format) return false
    const sound = this.sound
    let stream: MediaStream | undefined
    let mix: MediaStreamAudioDestinationNode | undefined
    let failed = false
    let size = 0
    const parts: Blob[] = []
    const release = () => {
      if (mix && sound) sound.output.disconnect(mix)
      stream?.getTracks().forEach((track) => track.stop())
    }
    try {
      stream = this.canvas.captureStream(30)
      if (sound) {
        mix = sound.ctx.createMediaStreamDestination()
        sound.output.connect(mix)
        stream.addTrack(mix.stream.getAudioTracks()[0])
      }
      const format = this.format
      const encoder = new MediaRecorder(stream, {
        mimeType: format,
        videoBitsPerSecond: 9500000,
        audioBitsPerSecond: 160000,
      })
      encoder.ondataavailable = ({ data }) => {
        if (!data.size) return
        parts.push(data)
        size += data.size
        if (size >= maxBytes && this.recorder === encoder) this.stop()
      }
      encoder.onerror = () => {
        failed = true
        if (this.recorder === encoder) this.stop()
      }
      encoder.onstop = () => {
        if (this.recorder === encoder) this.stop()
        release()
        if (failed || !size) return this.message('Не удалось записать видео')
        const type = format.split(';')[0]
        const download = document.createElement('a')
        download.href = URL.createObjectURL(new Blob(parts, { type }))
        download.download = 'nightshift-' + Date.now() + (type === 'video/mp4' ? '.mp4' : '.webm')
        download.click()
        window.setTimeout(() => URL.revokeObjectURL(download.href), 15000)
      }
      encoder.start(1000)
      this.recorder = encoder
      this.label(0)
      this.last = performance.now()
      this.timer = window.setInterval(() => {
        const elapsed = Math.floor((performance.now() - this.last) / 1000)
        if (elapsed >= seconds) this.stop()
        else this.label(elapsed)
      }, 500)
      return true
    } catch {
      release()
      this.message('Браузер не смог начать запись')
      return false
    }
  }
  stop() {
    const encoder = this.recorder
    if (!encoder) return
    window.clearInterval(this.timer)
    this.recorder = undefined
    this.label(0)
    if (encoder.state !== 'inactive') encoder.stop()
  }
}
