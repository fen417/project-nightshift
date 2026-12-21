import { events, goal, kinds, districts } from '../../shared/race'
import { models } from '../../shared/catalog'
import type { Career } from '../career'
import { clock, icon, money, pad } from './icons'
import { drawMap } from './hud'
export function board(c: Career, i: number) {
  const e = events[i],
    d = districts[e.area]
  const cleared = c.p.wins.includes(i),
    record = c.p.records[i]
  const end = c.p.wins.includes(events.length - 1)
  return `<div class="title"><h2>Карьера</h2><span>${pad(c.p.wins.length)} / ${events.length}　<em>${end ? 'Эфир восстановлен' : 'Ночная смена'}</em></span></div>
 <div class="districts">${districts.map((a, j) => `<button class="${e.area === j ? 'chosen' : ''}" data-act="event.${j * 3}">${pad(j + 1)}　${a.name} <small>${c.victories(j)}/3</small></button>`).join('')}</div>
 <div class="board"><section>
 ${events.map((a, j) => (a.area !== e.area ? '' : `<button class="race-card ${j === i ? 'chosen' : ''}" data-act="event.${j}"><span>${icon(c.p.wins.includes(j) ? 'check' : 'flag')} ${a.title}</span><small>${kinds[a.kind]} / ${Math.round(a.length)} м</small></button>`)).join('')}
 <div class="message"><h3>${d.rival}　//　${models[d.car].name}</h3>${d.bio}<p>«${end && e.area === 3 ? 'Слышишь? Все четыре района снова на одной частоте. Эта ночь твоя.' : d.message}»</p></div>
 </section>
 <div class="map"><canvas width="800" height="800" id="citymap"></canvas><span class="north">↑ N</span></div>
 <section class="brief"><h3>${kinds[e.kind]}　/　${pad(i + 1)}</h3><h2>${e.title}</h2>
 <p>${goal(e)}</p>
 <div class="line">Награда <b>${money(cleared ? Math.floor(e.reward * 0.32) : e.reward)}</b></div>
 <div class="line">Лучшее время <b>${record ? clock(record) : '—'}</b></div>
 ${c.open(i) ? `<button class="primary wide-btn" data-act="run.${i}">${cleared ? 'Ещё заезд' : 'На старт'} ${icon('go')}</button>` : `<p class="locked">Нужны две победы в районе «${districts[i === 11 ? 3 : e.area - 1].name}»</p>`}
 </section></div>
 ${c.p.badges.length ? `<div class="medals">${icon('cup')} ${c.p.badges.join('　/　')}</div>` : ''}`
}
export function mapFor(i: number) {
  drawMap(
    document.querySelector<HTMLCanvasElement>('#citymap')!.getContext('2d')!,
    undefined,
    events[i].start,
    events[i].length,
    events[i].route,
  )
}
