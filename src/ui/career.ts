import { forestColor, mapRaces, openSeries, raceLocation, sortedRaceIds } from './raceOptions'
import { starts } from '../world/venues'
import { roadNames } from '../../shared/roads'
import './career.css'
import { districtGoals, qualifierTally } from '../careerKings'
import { kings } from '../../shared/streetKings'
import { challenges, league, styles } from '../../shared/challenges'
import { events, finale, goal, kinds, districts, optionalRace, rivalCount, type Kind } from '../../shared/race'
import { models } from '../../shared/catalog'
import type { Career } from '../career'
import { clock, icon, money, pad } from './icons'
import { policeCompact } from './policeDossier'

import { crewColors, capturedColor } from '../world/teams'
export { crewColors, capturedColor }
export const ownerColor = (c: Career, area: number) => (c.controls(area) ? capturedColor : crewColors[area])
export const seals = [
  'M3 13L28 22L49 8L40 26L59 27L22 48L30 32L18 29L34 27L12 22Z M31 38L43 30H35Z',
  'M3 16L25 6L21 15L43 6L39 15L61 6L50 35L33 49L40 28L16 43L21 30L7 36L14 21Z M23 27L43 19L44 16L25 21Z',
  'M1 43L23 12L29 20L40 3L63 43L45 35L40 21L32 36L23 28L17 36L29 47Z M45 41L59 47H38Z',
  'M7 9L32 2L57 9L54 30L32 49L10 30Z M16 16L19 28L27 34L29 22L23 15Z M48 16L41 15L35 22L37 34L45 28Z M28 11L32 17L36 11Z',
  'M5 29L16 18L25 26L48 5L61 11L25 46Z M0 35L5 33L18 47L12 46Z',
]
export const crest = (i: number) =>
  `<svg class="crew-seal" viewBox="0 0 64 52" aria-hidden="true" fill="currentColor"><path fill-rule="evenodd" d="${seals[i]}"/></svg>`
const drawings: Record<Kind, string> = {
  drag: 'M4 21 7 3m13 18L17 3M12 20V5m-4 5 4-5 4 5m-7 5 3-3 3 3',
  sprint: 'M3 6h9l-3-3m3 3L9 9M3 12h17l-4-4m4 4-4 4M3 18h9l-3-3m3 3-3 3',
  circuit: 'M8 6h8a6 6 0 1 1 0 12H8A6 6 0 0 1 8 6m2-3 4 3-4 3m4 6-4 3 4 3',
  time: 'M6 9a8 8 0 1 1 0 9m6-12V3m-3 0h6m-2 11 4-4M3 12h5m-6 3h4',
  drift: 'M3 20c0-6 16-4 14-10M9 22c0-4 16-3 12-13M7 6l9-4 2 6-9 3Z',
  checkpoint: 'M4 20V5h16v15M5 10h14M9 5v5m6-5v5m-6 8 3-3 3 3',
  knockout: 'M5 20 19 5M5 5l14 15M3 10l7-7m4 0 7 7M4 16v4h4m8 0h4v-4',
  trap: 'M3 18a10 10 0 1 1 18 0M12 17l6-8m-6-3V4M4 10l2 1m6 4a2 2 0 1 1 0 4 2 2 0 1 1 0-4',
  highway: 'M3 21 9 3m6 0 6 18M12 3v3m0 3v4m0 3v5',
  duel: 'M3 6l5 5 4-7 4 7 5-5-2 11H5ZM6 20h12',
}
export const raceIcon = (i: number) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="${drawings[events[i].kind]}"/></svg>`
export const rounds = (area: number) =>
  events
    .flatMap((e, id) => (!optionalRace(e) && e.area === area ? [id] : []))
    .sort((a, b) => Number(a === finale) - Number(b === finale))
export function territoryStrip(c: Career, focus: number) {
  return districts
    .map((d, i) => {
      const ours = c.controls(i),
        q = c.qualifying(i),
        pending = c.needsRival(i)
      return `<button data-act="sector.${i}" style="--team:${ownerColor(c, i)}" aria-pressed="${i === focus}">
      ${crest(ours ? 4 : i)}
      <span><strong>${d.name}</strong><small>${ours ? 'Захвачен' : pending ? 'Победите лидера' : 'С соперниками ' + Math.min(q.rivals, districtGoals.rivals) + '/' + districtGoals.rivals}</small></span>
      <b>${ours ? icon('check') : pending ? icon('flag') : Math.min(q.wins, districtGoals.wins) + ' / ' + districtGoals.wins}</b>
      <i style="--claim:${ours || pending ? 100 : 100 * (Math.min(q.wins, districtGoals.wins) + Math.min(q.rivals, districtGoals.rivals)) / (districtGoals.wins + districtGoals.rivals)}%"></i></button>`
    })
    .join('')
}
const raceArea: Record<number, string> = {
  16: 'Бульвар Мираж',
  17: 'Мираж · Марина',
  18: 'Мираж · Мыс Семи Ветров',
  19: 'Радиогорный перевал',
  20: 'Радиогора · Высотное шоссе',
  21: 'Радиогорный перевал',
  22: 'Вектор · Взлётная полоса',
  23: 'Аэродром Вектор',
  24: 'Вектор · Сосновый кряж',
  25: 'Коксохим · печи',
  26: 'Коксохим · Старый карьер',
  27: 'Старый карьер',
  28: 'Марина · Мираж',
  29: 'Мыс Семи Ветров · Мираж',
  30: 'Высотное шоссе · Радиогора',
  31: 'Все четыре района',
}
export function raceBrief(c: Career, id: number, mode?: Kind) {
  const e = events[id],
    d = districts[e.area],
    win = c.p.wins.includes(id),
    open = c.open(id)
  const bonus = challenges[id],
    got = c.p.bonuses.includes(id),
    last = c.p.records[id]
  const wins = c.victories(e.area),
    taken = c.controls(e.area)
  const tally = qualifierTally(c.qualifying(e.area))
  const before = e.area - 1
  const series = openSeries(e)
  const hint = series ? 'Награды и рекорды сохраняются. Победы в серии не идут в зачёт района.' : !open
    ? `${id === finale && c.areaOpen(3) ? 'До дуэли: ' + tally : "Сначала захвати район «" + districts[before].name + "»"}`
    : id === finale
      ? win
        ? 'Эфир Лиоры восстановлен'
        : 'Финальная дуэль с Вегой'
      : taken
        ? 'Район под вашим контролем'
        : c.needsRival(e.area)
          ? 'Получен личный вызов. Для захвата выиграй отдельную дуэль.'
          : 'Выиграй шесть разных заездов района, из них минимум два с соперниками. Повторы не считаются.'
  const options = mode ? mapRaces(!!e.north, mode) : series ?? rounds(e.area)
  const badges = sortedRaceIds(options)
    .map(
      (i) =>
        `<button class="${i === id ? 'chosen' : ''}" data-act="event.${i}" aria-label="${events[i].title} · ${kinds[events[i].kind]}" title="${events[i].title} · ${kinds[events[i].kind]}" aria-pressed="${i === id}">${mode ? `<small>${(events[i].length / 1000).toFixed(1).replace('.', ',')} км</small>` : raceIcon(i)}${c.p.wins.includes(i) ? icon('check') : !c.open(i) ? icon('lock') : ''}</button>`,
    )
    .join('')
  const score = c.p.scores[id]
  const archive = (label: string, time: number, points: number) =>
    time ? `<div class="line">${label} · архив<b>${clock(time)}${points ? ' · ' + Math.floor(points) + (e.kind === 'trap' ? ' км/ч' : ' очк.') : ''}</b></div>` : ''
  const seriesWins = series ? series.filter(i => c.p.wins.includes(i)).length : wins
  const location = e.north ? roadNames[starts[id].ri] : raceArea[id] ?? raceLocation(e)
  return `<section class="territory-hero" style="--team:${e.north ? forestColor : ownerColor(c, e.area)}">
    ${e.north ? raceIcon(id) : crest(taken ? 4 : e.area)}
    ${series ? `<div><small>Открытая серия · ${seriesWins}/${series.length}</small><strong>${raceLocation(e)}</strong><span>${e.north ? 'Лесные трассы' : 'Уличные старты'} · без квалификации</span></div>` : `<div><small>Район ${pad(e.area + 1)}　/　${taken ? 'Захвачен' : c.needsRival(e.area) ? 'Вызов' : tally}</small>
    <strong>${d.name}</strong>
    <span>${taken ? 'Ваша команда' : league[e.area] + ' · ' + d.rival}</span></div>`}
  </section>
  <div class="claim-line ${!open ? 'closed' : ''}">${!open ? icon('lock') : (series ? win : taken) ? icon('check') : icon('flag')}<span>${hint}</span></div>
  ${series ? '' : `<section class="king-card"><small>ЛИЧНЫЙ ВЫЗОВ · ${styles[e.area].style}</small><strong>${d.rival} / ${kings[e.area].title}</strong><p>${kings[e.area].story}</p><small>${models[d.car].name} · Наградной обвес «${kings[e.area].reward}»</small>${e.area===2 ? '<p>Два спуска: преследуй Иду, затем защищай набранные очки. Ближе к лидеру — больше очков за метр. Отставание свыше 115 м на 4 с — потеря контакта; обгони на 25 м и удержи 4 с, чтобы взять оставшиеся очки спуска. При равных очках ты сохраняешь запас.</p>' : ''}</section>`}
  ${e.north ? '' : policeCompact(c.p, c.p.car)}
  <nav class="stage-choices" style="--choices:${Math.min(options.length, mode || e.north ? 5 : 8)}" aria-label="${mode ? kinds[mode] : series ? raceLocation(e) : 'Гонки района'}">${badges}</nav>
  <div class="event-name"><h3>${kinds[e.kind]}　/　${Math.round(e.length)} м ${win ? '　✓' : ''}</h3><h2>${e.title}</h2><small class="course-location">${e.laps === 2 ? '2 круга · ' : ''}${location}</small></div>
  <p class="assignment">${goal(e)}</p>
  <div class="prize-row"><div><small>Приз</small><strong>${money(win ? Math.floor(e.reward * 0.32) : e.reward)}</strong></div>
  <div><small>Рекорд</small><strong>${last ? clock(last) : '—'}</strong></div></div>
  ${archive('Прежняя трасса', c.p.retiredRecords[id], c.p.retiredScores[id])}
  ${archive('Короткая трасса', c.p.previousRecords[id], c.p.previousScores[id])}
  ${score ? `<div class="line">Лучший результат<b>${Math.floor(score)} ${e.kind === 'trap' ? 'км/ч' : 'очк.'}</b></div>` : ''}
  <div class="extra ${got ? 'complete' : ''}"><div><b>${bonus.name}</b><span>${got ? icon('check') + ' Получено' : '+' + money(bonus.prize)}</span></div><p>${bonus.goal} · Только за победу</p></div>
  <div class="rival-strip">${crest(e.area)} <span><b>${d.rival}</b> · ${rivalCount(e) ? 'На старте · ' + models[e.kind === 'drag' ? c.build.id : d.car].name : 'Сольный заезд'}<small>${d.bio}</small></span></div>
  <p class="sector-score">${series ? raceLocation(e) : 'Заезды в районе'}　<b>${seriesWins} / ${series?.length ?? rounds(e.area).length}</b></p>
  ${e.north ? policeCompact(c.p, c.p.car) : ''}`
}
