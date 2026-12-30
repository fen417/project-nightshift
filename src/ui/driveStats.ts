import { FrameTimes, type NetHealth } from '../multiplayer/diagnostics'
import type { Link } from '../client'
import type { View } from '../rendering/view'

const dec = (n: number, d = 0) => Number(n.toFixed(d)).toString().replace('.', ',')
const ms = (n?: number, d = 0) => (n === undefined || !Number.isFinite(n) ? '—' : dec(n, d) + ' мс')
const bytes = (n?: number) =>
  n === undefined ? '—' : n < 1024 ? Math.round(n) + ' Б' : dec(n / 1024, 1) + ' КиБ'
export function healthLines(d: NetHealth) {
  const lane = d.lane === 'rtc-fresh' ? ' · свежие снимки' : d.lane === 'rtc-ordered' ? ' · по порядку' : ''
  const role = d.role === 'server' ? 'WSS / сервер' : d.role === 'host' ? 'WebRTC / хост' : 'WebRTC / гость'
  const rtt = d.role === 'host' ? 'RTT локально' : 'RTT ' + ms(d.rttMs)
  const lines = [
    role + lane,
    rtt + '   ·   Джиттер ' + ms(d.jitterMs),
    'Приход ' + ms(d.intervalMs) + '   ·   Давность ' + ms(d.ageMs),
    'Буфер ' + ms(d.delayMs) + '   ·   Пропуски № ' + (d.skipped ?? '—'),
  ]
  lines.push(
    'Очередь ↑ ' +
      bytes(d.queueBytes) +
      '   ·   Цикл хоста ' +
      ms(d.role === 'host' ? d.hostStepMs : undefined, 1),
  )
  return lines.join('\n')
}
export class DriveStats {
  private frames?: FrameTimes
  private last = -Infinity
  private lastLink?: Link
  private reconnecting = false
  constructor(
    private line: HTMLElement,
    private detail: HTMLElement | null,
  ) {}
  update(now: number, visible: boolean, view: View, link?: Link) {
    const changed =
      !!this.frames !== visible || link !== this.lastLink || !!link?.reconnecting !== this.reconnecting
    this.lastLink = link
    this.reconnecting = !!link?.reconnecting
    if (visible) {
      this.frames ??= new FrameTimes()
      this.frames.frame(now)
    } else {
      this.frames = undefined
    }
    link?.measure(visible)
    if (!changed && now - this.last < 300) return
    this.last = now
    let text = ''
    if (visible) {
      const e = view.engine,
        p95 = this.frames?.p95(now)
      text =
        Math.round(e.getFps()) +
        ' FPS · ' +
        (p95 === undefined ? 'Кадр ' + ms(this.frames?.lastMs, 1) : 'Кадр P95 ' + ms(p95, 1)) +
        ' · ' +
        e.getRenderWidth() +
        ' × ' +
        e.getRenderHeight() +
        ' · ' +
        e._drawCalls.current +
        ' DC' + (view.temporalMode === 2 ? ' · TAA 75%' : view.temporalMode === 1 ? ' · TAA' : '')
      // Query already maintained scene/stream counters only at the opt-in
      // 300 ms text cadence. No GPU synchronization, mesh walk or readback.
      const candidates = view.scene?.getActiveMeshCandidates().length
      const stream = view.stream?.stats(), resident = stream?.resident
      if (candidates !== undefined && resident !== undefined)
        text += ' · Канд. ' + candidates + ' · Дет. ' + resident
      if (stream && view.stream?.pvs) {
        const pvs = view.stream.pvs
        text += '\nCPU рендер ' + ms(view.renderCpuMs,1) + ' · GPU ' + ms(view.renderGpuMs,1) +
          ' · Отсечено ' + pvs.rejected + ' · Стены ' + pvs.hidden + ' · Рельеф ' + pvs.terrainHidden + ' · Отраж. ' + view.captureRejects +
          ' · Загрузка ' + ms(stream.lastUploadMs,1)
      }
    } else if (link) text = link.localAuthority ? 'ХОСТ' : 'RTT ' + ms(link.rttMs)
    if (this.reconnecting) text = 'НЕТ СВЯЗИ'
    if (this.line.textContent !== text) this.line.textContent = text
    if (this.detail) {
      this.detail.hidden = !visible || !link || this.reconnecting
      if (!this.detail.hidden && link) {
        const report = healthLines(link.diagnostics())
        if (this.detail.textContent !== report) this.detail.textContent = report
      }
    }
  }
}
