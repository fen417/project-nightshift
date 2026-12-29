import { qualifierTally } from '../careerKings'
import type { FameResult } from '../fame'
import { fameReceipt } from './fameDossier'
import { kings } from '../../shared/streetKings'
import type { Career } from '../career'
import type { Session } from '../../shared/session'
import { events, districts, kinds, type Run } from '../../shared/race'
import { models } from '../../shared/catalog'
import { challenges, driverName } from '../../shared/challenges'
import { crest, ownerColor, crewColors } from './career'
import { boundaries } from '../../shared/territories'
import { clock, pad, money, icon } from './icons'
import { openSeries, raceLocation } from './raceOptions'
const row = (label: string, value: string | number) => `<div class="line">${label}<b>${value}</b></div>`
const kmh = (v: number, target?: number) =>
  (Math.floor(v * 10) / 10).toLocaleString('ru-RU') + (target ? ' / ' + target : '') + ' км/ч'
export function metric(r: Run) {
  const e = r.event
  switch (e.kind) {
    case 'drag':
      return (
        row('Старт', r.drag?.launch ? 'Идеальный' : 'Обычный') +
        row('Идеальные переключения', (r.drag?.perfect ?? 0) + ' / ' + (r.drag?.shifts ?? 0)) +
        row('Скорость на финише', r.failed ? '—' : kmh(r.finishSpeed))
      )
    case 'drift':
      return (
        row('Дрифт', Math.floor(r.score) + ' / ' + e.target + ' очк.') +
        row('Лучшая серия', Math.floor(r.drift?.best ?? 0) + ' очк.')
      )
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
function districtsWon(c: Career, area: number, captured: boolean) {
  const tiles = boundaries.map((vertices, id) => {
    const focus = id === area
    const color = ownerColor(c, id)
    const points = vertices.map(([x, z]) => x + ',' + -z).join(' ')
    return `<polygon points="${points}" fill="${color}" fill-opacity="${focus ? 1 : c.controls(id) ? 0.76 : 0.24}" class="${focus && captured ? 'transfer' : ''}" style="--from:${crewColors[id]}" stroke="${focus ? '#fff' : '#071122'}" stroke-width="24"/>`
  })
  return `<svg class="result-map" viewBox="-1560 -3480 3340 5390" stroke-linejoin="round" aria-hidden="true">${tiles.join('')}</svg>`
}
export function finishScreen(
  s: Session,
  c: Career,
  prize: ReturnType<Career['complete']>,
  watch = false,
  story = false,
  fame?: FameResult,
) {
  const r = s.run!,
    e = r.event,
    id = e.crown && e.area===3 ? kings[3].anchor : events.indexOf(e),
    goal = challenges[id]
  const { captured, win, rep, credits, bonus, first, badge, prior, unlocks, showroom } = prize
  const series = openSeries(e)
  if (e.crown && e.area < 3) {
    const k = kings[e.area], mountain = s.mountain
    return `<div class="results"><h3>Короли улиц　/　${districts[e.area].name}</h3><div class="finish-title"><h2>${win ? 'Дуэль выиграна' : 'Дуэль проиграна'}</h2><strong>${clock(r.time)}</strong></div>
      <h3>${k.title} · ${districts[e.area].rival}</h3>${mountain ? `<p>${mountain.finishReason}</p>${row('Твоё преследование', Math.round(mountain.phase===1 ? mountain.earned : mountain.bank))}${row('Преследование Иды', mountain.phase===2 ? Math.round(mountain.earned) : '—')}` : ''}
      ${captured ? `<p>Район твой. В гараже открыт обвес «${k.reward}».</p>` : win ? '<p>Реванш завершён. Награда за район уже получена.</p>' : '<p>Район не изменился. Повтори дуэль со старта.</p>'}
      ${row('Награда',money(credits))}${prior ? row('Предыдущий рекорд дуэли',clock(prior)) : ''}<div class="actions"><button class="primary" data-act="cruise">В город</button><button data-act="retry">Повторить дуэль</button>${watch ? '<button data-act="watch">Смотреть заезд</button>' : ''}<button data-act="career">Карта карьеры</button><button data-act="garage">Гараж</button></div></div>`
  }
  const place = s.runs.map((run, i) => ({ run, i })).sort((a, b) => a.run.position - b.run.position)
  const top = place[0].run
  const reason = r.failed
    ? (
        {
          drag:
            r.drag?.failure === 'engine'
              ? 'Перегрев двигателя'
              : r.drag?.failure === 'traffic'
                ? 'Столкновение со встречной машиной'
                : 'Столкновение с ограждением',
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
    e.crown && captured ? 'В гараже открыт обвес «'+kings[e.area].reward+'»' : '',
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
  ${first && series ? `<div class="claim-award"><div><b>${raceLocation(e)}</b><span>Открытая серия · победа записана</span></div><strong>${series.filter(i=>c.p.wins.includes(i)).length} / ${series.length}<small>Заезды</small></strong></div>` : first ? `<div class="claim-award ${captured ? 'taken' : ''}" style="--team:${ownerColor(c, e.area)}">${crest(c.controls(e.area) ? 4 : e.area)}<div><b>${districts[e.area].name}</b><span>${captured ? 'Район захвачен' : c.controls(e.area) ? 'Заезд выигран' : c.needsRival(e.area) ? 'Открыта дуэль с лидером района' : qualifierTally(c.qualifying(e.area))}</span></div>${districtsWon(c, e.area, captured)}<strong>${c.territory} / 4<small>Районы</small></strong></div>` : ''}
  <div class="times">
    <section>${standings}${metric(r)}
    ${e.kind === 'checkpoint' ? row('Контрольные точки', r.gate + ' / ' + r.gates.length) : ''}
    ${row('Пиковая скорость', kmh(r.peak))}
    ${row('Удары / возвраты', r.hits + ' / ' + r.resets)}
    ${prior ? row('Прежний рекорд', clock(prior) + (win && prior > r.time ? '　−' + (prior - r.time).toFixed(2) + ' с' : '')) : ''}
    </section>
    <section>
    <div class="total">${money(credits)}　<small>+${rep} RP</small></div>
    ${fameReceipt(fame)}
    ${row(first ? 'Первая победа' : win ? 'Повторная победа' : 'За участие', money(credits - bonus - (badge ? 1500 : 0)))}
    ${badge ? row(icon('cup') + badge, money(1500)) : ''}
    <div class="extra ${bonus ? 'complete' : ''}"><div><b>${goal.name}</b><span>${bonus ? '+' + money(bonus) : text}</span></div>
    <p>${goal.goal}</p></div>
    ${unlocked.map((x) => `<p class="epic">${x}</p>`).join('')}
    ${first ? `<button class="icon onair" data-act="radio.${id}">${icon('sound')} Сообщение от ${['Мики', 'Яна', 'Иды', 'Веги'][e.area]} ${icon('go')}</button>` : ''}
    </section>
  </div>
  <div class="actions">
  <button class="${story || win ? 'primary' : 'ghost'}" data-act="cruise">${story ? 'Продолжить в городе' : 'В город'} ${icon('go')}</button>
  <button class="${story || win ? 'ghost' : 'primary'}" data-act="retry">Повторить</button>
  ${watch ? `<button class="ghost" data-act="watch">${icon('play')} Смотреть заезд</button>` : ''}
  <button class="ghost" data-act="career">Карта карьеры</button>
  <button class="ghost" data-act="garage">Гараж</button>
  <button class="ghost" data-act="home">Главное меню</button>
  </div></div>`
}
