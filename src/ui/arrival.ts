import type { Session } from '../../shared/session'
import { clock, pad, icon } from './icons'
import { kinds } from '../../shared/race'
import { raceLocation } from './raceOptions'
import './arrival.css'

// The composited WebGL surface remains in the document. No pixel readback,
// file, texture copy, or modifiable race clock is needed to hold the shot.
export function holdFinish(
  ui: HTMLElement,
  canvas: HTMLCanvasElement,
  s: Session,
  draw: () => void,
  done: () => void,
) {
  const run = s.run!,
    win = !run.failed && run.position === 1
  const title = run.failed ? 'Заезд окончен' : win ? 'Победа' : 'Финиш'
  const rank = run.failed ? '—' : pad(run.position)
  const speed = Math.round(s.player.groundSpeed * 3.6)
  ui.innerHTML = `<div class="arrival ${win ? 'arrival-won' : ''}" role="status">
    <div class="arrival-top"><span><i></i> ${raceLocation(run.event)}</span><b>${kinds[run.event.kind]}</b></div>
    <div class="arrival-event">${run.event.title}</div>
    <div class="arrival-bottom">
      <div class="arrival-cut"><b>${title}</b>${s.runs.length > 1 && !run.failed ? `<em>${rank}<small> / ${pad(s.runs.length)}</small></em>` : ''}</div>
      <div class="arrival-time">${clock(run.time)}<span>${speed} км/ч</span></div>
    </div>
    <button data-act="standings">Результаты ${icon('go')}</button>
  </div>`
  draw()
  canvas.classList.add('finish-hold')
  const resize = () => draw()
  window.addEventListener('resize', resize)
  const timeout = window.setTimeout(
    done,
    matchMedia('(prefers-reduced-motion: reduce)').matches ? 1150 : 2130,
  )
  return () => {
    clearTimeout(timeout)
    window.removeEventListener('resize', resize)
    canvas.classList.remove('finish-hold')
  }
}

// Reading the breakdown, using the pad, or leaving the tab cancels automatic
// departure. Nothing persists into the next result screen or a replay.
export function streetCountdown(ui: HTMLElement, depart: () => void) {
  const screen = ui.querySelector<HTMLElement>('.screen')!
  const button = document.createElement('button')
  button.className = 'arrival-return'
  button.setAttribute('aria-label', 'Остановить автоматический выезд в город')
  button.innerHTML = `<span>В город через <b>8</b> с</span><strong>Остаться</strong>`
  const seconds = button.querySelector('b')!
  screen.querySelector('.finish-title')!.append(button)
  const events = new AbortController()
  const start = performance.now()
  const cancel = () => {
    events.abort()
    clearInterval(tick)
    button.remove()
  }
  const tick = window.setInterval(() => {
    if (document.hidden || !button.isConnected) return cancel()
    const left = Math.ceil(8 - (performance.now() - start) / 1000)
    if (left <= 0) {
      cancel()
      depart()
    } else if (seconds.textContent !== String(left)) seconds.textContent = String(left)
  }, 125)
  const signal = events.signal
  button.addEventListener('click', cancel, { signal })
  screen.addEventListener('wheel', cancel, { passive: true, signal })
  screen.addEventListener('touchmove', cancel, { passive: true, signal })
  screen.addEventListener(
    'focusin',
    (e) => {
      if (e.target !== button) cancel()
    },
    { signal },
  )
  window.addEventListener('blur', cancel, { signal })
  document.addEventListener('visibilitychange', cancel, { signal })
  return cancel
}
