import type { WarmStage } from '../multiplayer/gridWarmup'
import { kinds } from '../../shared/race'
import { onlineEvent } from '../../shared/onlineCourses'
export function gridLoading(root: HTMLElement, event: number, humans: number, laps?: number) {
  const e = onlineEvent(event, laps)
  root.innerHTML = `<section class="grid-loading" aria-label="Загрузка сетевого заезда"><div class="grid-load-card"><span class="pit-kicker">ЛИОРА　/　СЕТЕВОЙ ЗАЕЗД</span><h2>${e.title}</h2><p class="grid-load-route">${kinds[e.kind]} · ${Math.round(e.length).toLocaleString('ru-RU')} м</p><div class="grid-load-steps"><span>01 · Машины</span><span>02 · Материалы</span><span>03 · Пилоты</span></div><p class="grid-load-label" role="status">Подготовка стартовой решётки…</p><small class="grid-load-peers"></small><button class="ghost" data-act="home">Покинуть комнату</button></div></section>`
  const pane = root.querySelector<HTMLElement>('.grid-loading')!,
    label = pane.querySelector('.grid-load-label')!,
    peers = pane.querySelector('.grid-load-peers')!
  const set = (n: Element, t: string) => {
    if (n.textContent !== t) n.textContent = t
  }
  const update = (ready: number, required: number) =>
    set(peers, 'К старту готовы: ' + ready + ' / ' + required + ' пилотов')
  update(0, humans)
  return {
    stage(phase: WarmStage, done?: number, total?: number) {
      pane.dataset.stage = phase
      set(
        label,
        phase === 'cars'
          ? 'Загрузка моделей: ' + done + ' / ' + total
          : phase === 'materials'
            ? 'Подготовка материалов и первого кадра…'
            : 'Ваша машина готова. Ждём остальных пилотов…',
      )
    },
    update,
  }
}
