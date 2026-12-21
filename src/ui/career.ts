import './career.css'
import { unread } from './radio'
import { challenges } from '../../shared/challenges'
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
  const goal2 = challenges[i],
    got = c.p.bonuses.includes(i),
    newMessages = unread(c)
  const end = c.p.wins.includes(events.length - 1)
  const wins = c.victories(e.area)
  const line =
    e.area === 3 && end
      ? 'Слышишь? Все четыре района снова на одной частоте. Эта ночь твоя.'
      : wins === 3
        ? 'Все три победы твои. Вернёшься за личным рекордом?'
        : wins === 2
          ? e.area === 3
            ? 'Линия работает. Встретимся на кольце у порта.'
            : 'Частота открыта. В эфире уже ждёт ' +
              districts[e.area + 1].rival +
              '. Можешь вернуться за третьей победой.'
          : d.message
  return `<div class="title channel-heading"><h2>Карьера</h2><button class="icon onair" data-act="radio">${icon('sound')} Эфир ${newMessages ? `<i>${newMessages}</i>` : ''}</button><span>${pad(c.p.wins.length)} / ${events.length}　<em>${end ? 'Эфир восстановлен' : 'Ночная смена'}</em></span></div>
 <div class="districts">${districts.map((a, j) => `<button class="${e.area === j ? 'chosen' : ''}" data-act="event.${j * 3}">${pad(j + 1)}　${a.name} <small>${c.victories(j)}/3</small></button>`).join('')}</div>
 <div class="board"><section>
 ${events.map((a, j) => (a.area !== e.area ? '' : `<button class="race-card ${j === i ? 'chosen' : ''}" data-act="event.${j}"><span>${icon(c.p.wins.includes(j) ? 'check' : 'flag')} ${a.title}</span><small>${kinds[a.kind]} / ${Math.round(a.length)} м</small></button>`)).join('')}
 <div class="message"><h3>${d.rival}　//　${models[d.car].name}</h3>${d.bio}<p>«${line}»</p></div>
 </section>
 <div class="map"><canvas width="800" height="800" id="citymap"></canvas><span class="north">↑ N</span></div>
 <section class="brief"><h3>${kinds[e.kind]}　/　${pad(i + 1)}</h3><h2>${e.title}</h2>
 <p>${goal(e)}</p>
 <div class="line">Награда <b>${money(cleared ? Math.floor(e.reward * 0.32) : e.reward)}</b></div>
 <div class="line">Лучшее время <b>${record ? clock(record) : '—'}</b></div>
 ${c.p.scores[i] ? `<div class="line">Рекорд <b>${Math.floor(c.p.scores[i])} ${e.kind === 'trap' ? 'км/ч' : 'очк.'}</b></div>` : ''}
 <div class="extra ${got ? 'complete' : ''}"><div><b>${goal2.name}</b><span>${got ? icon('check') + ' Получено' : '+' + money(goal2.prize)}</span></div><p>${goal2.goal} · Только за победу</p></div>
 ${c.open(i) ? `<button class="primary wide-btn" data-act="run.${i}">${cleared ? 'Ещё заезд' : 'На старт'} ${icon('go')}</button><button class="icon pathfinder" data-act="gps.${i}">${icon('map')} Доехать до старта</button>` : `<p class="locked">Нужны две победы в районе «${districts[i === 11 ? 3 : e.area - 1].name}»</p>`}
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
