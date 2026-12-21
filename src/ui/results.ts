import type { Career } from '../career'
import type { Session } from '../../shared/session'
import { events, districts, kinds, type Run } from '../../shared/race'
import { models } from '../../shared/catalog'
import { challenges, driverName } from '../../shared/challenges'
import { clock, pad, money, icon } from './icons'
const row = (label: string, value: string | number) => `<div class="line">${label}<b>${value}</b></div>`
const kmh = (v: number, target?: number) =>
  (Math.floor(v * 10) / 10).toLocaleString('ru-RU') + (target ? ' / ' + target : '') + ' км/ч'
export function metric(r: Run) {
  const e = r.event
  switch (e.kind) {
    case 'drift':
      return row('Дрифт', Math.floor(r.score) + ' / ' + e.target + ' очк.')
    case 'trap':
      return (
        row('Средняя на радарах', kmh(r.score, e.target)) +
        `<div class="trap-grid">${r.traps.map((v, i) => `<span class="${v >= e.target ? 'fast' : ''}"><small>${pad(i + 1)}</small>${Math.round(v)}</span>`).join('')}</div>`
      )
    case 'duel':
    case 'circuit':
      return r.laps.map((t, i) => row('Круг ' + (i + 1), clock(t))).join('')
    case 'time':
    case 'checkpoint':
      return row(
        r.failed ? 'Лимит' : 'Запас времени',
        clock(r.failed ? r.limit : Math.max(0, r.limit - r.time)),
      )
    case 'highway':
      return row('Средняя за заезд', kmh((3.6 * e.length) / r.time, e.target))
    case 'knockout':
      return row('Статус', r.failed ? 'Выбывание' : 'Дистанция пройдена')
    default:
      return ''
  }
}
export function finishScreen(s: Session, c: Career, prize: ReturnType<Career['complete']>, watch = false) {
  const r = s.run!,
    e = r.event,
    id = events.indexOf(e),
    goal = challenges[id]
  const { win, rep, credits, bonus, first, badge, prior, unlocks, showroom } = prize
  const place = s.runs.map((run, i) => ({ run, i })).sort((a, b) => a.run.position - b.run.position)
  const top = place[0].run
  const reason = r.failed
    ? (
        {
          knockout: 'Ты выбыл из гонки',
          time: 'Время вышло',
          checkpoint: 'Время вышло',
          drift: 'Не хватило очков',
          highway: 'Средняя скорость ниже цели',
          trap: 'Средняя скорость ниже цели',
        } as Partial<Record<typeof e.kind, string>>
      )[e.kind]
    : ''
  const headline = win ? 'Победа' : r.failed ? 'Попробуй ещё' : r.position + ' место'
  const standings =
    place.length === 1
      ? ''
      : `<div class="standings">
    ${place
      .map(({ run: t, i }) => {
        const delta = t.failed
          ? 'Выбыл · ' + clock(t.time)
          : !t.done
            ? Math.max(1, Math.ceil(e.length - t.progress)) + ' м до финиша'
            : t === top
              ? clock(t.time)
              : '+' + (t.time - top.time).toFixed(2) + ' с'
        return `<div class="${i ? '' : 'own'}"><i>${pad(t.position)}</i><b>${i ? driverName(e.area, i) : c.p.name}</b><small>${models[s.cars[i].build.id].name}</small><span>${delta}</span></div>`
      })
      .join('')}
    </div>`
  const newArea = unlocks.length > 1 ? districts[events[unlocks[0]].area] : null
  const unlocked = [
    newArea
      ? 'Открыт район «' + newArea.name + '»'
      : unlocks.length
        ? 'Открыта дуэль «' + events[unlocks[0]].title + '»'
        : '',
    showroom.length ? 'В продаже ' + showroom.join(', ') : '',
  ].filter(Boolean)
  const text = bonus
    ? 'Выполнено'
    : c.p.bonuses.includes(id)
      ? 'Получено ранее'
      : !win
        ? 'Нужна победа'
        : 'Цель пропущена'
  return `<div class="results">
  <h3>${kinds[e.kind]}　/　${e.title}</h3>
  <div class="finish-title"><h2>${headline}</h2><strong>${clock(r.time)}</strong></div>
  ${reason ? `<p class="locked">${reason}</p>` : ''}
  <div class="times">
    <section>${standings}${metric(r)}
    ${row('Ворота', r.gate + ' / ' + r.gates.length)}
    ${row('Пиковая скорость', kmh(r.peak))}
    ${row('Удары / возвраты', r.hits + ' / ' + r.resets)}
    ${prior ? row('Прежний рекорд', clock(prior) + (win && prior > r.time ? '　−' + (prior - r.time).toFixed(2) + ' с' : '')) : ''}
    </section>
    <section>
    <div class="total">${money(credits)}　<small>+${rep} RP</small></div>
    ${row(first ? 'Первая победа' : win ? 'Повторная победа' : 'За участие', money(credits - bonus - (badge ? 1500 : 0)))}
    ${badge ? row(icon('cup') + badge, money(1500)) : ''}
    <div class="extra ${bonus ? 'complete' : ''}"><div><b>${goal.name}</b><span>${bonus ? '+' + money(bonus) : text}</span></div>
    <p>${goal.goal}</p></div>
    ${unlocked.map((x) => `<p class="epic">${x}</p>`).join('')}
    ${first ? `<button class="icon onair" data-act="radio.${id}">${icon('sound')} Сообщение от ${['Мики', 'Яна', 'Иды', 'Веги'][e.area]} ${icon('go')}</button>` : ''}
    </section>
  </div>
  <div class="actions">
  ${win && c.p.wins.length < events.length ? `<button class="primary" data-act="run.${c.next}">${events[c.next].title} ${icon('go')}</button>` : ''}
  <button class="${win ? 'ghost' : 'primary'}" data-act="retry">Повторить</button>
  ${watch ? `<button class="ghost" data-act="watch">${icon('play')} Смотреть заезд</button>` : ''}
  <button class="ghost" data-act="career">Карьера</button>
  <button class="ghost" data-act="garage">Гараж</button>
  <button class="ghost" data-act="home">Главное меню</button>
  </div></div>`
}
