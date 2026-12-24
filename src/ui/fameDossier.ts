import { Career } from '../career'
import { qualifierTally } from '../careerKings'
import { districts } from '../../shared/race'
import { models } from '../../shared/catalog'
import { claimed, dossierRank, dossiers, points, type FameResult } from '../fame'
import type { Profile } from '../profiles/codec'
import { icon, money, pad } from './icons'
import { policeDossier } from './policeDossier'

const tiers = ['Неизвестная', 'На слуху', 'В эфире', 'Звезда улиц', 'Легенда Лиоры']
export function fameReceipt(r?: FameResult) {
  if (!r?.gained) return ''
  return `<div class="fame-receipt"><b>Известность машины +${r.gained}</b>${r.calls.map((name) => `<span>${name}</span>`).join('')}${r.credits ? `<span>Личная премия +${money(r.credits)}</span>` : ''}</div>`
}
export function fameDossier(p: Profile, car = p.car, rival = 0) {
  const career = new Career(p)
  const keys = p.fame?.[car] ?? [],
    score = points(keys),
    rank = dossierRank(score)
  const entries = dossiers
    .map((d, i) => ({ i, name: d.name, score: d.score }))
    .concat({ i: -1, name: p.name, score })
    .sort((a, b) => b.score - a.score || b.i - a.i)
  const d = dossiers[rival],
    n = d.progress(keys),
    paid = claimed(p, rival)
  const tickets = keys.filter((k) => k.startsWith('risk.')).length
  const escape = keys.filter((k) => k.startsWith('escape.')).length
  const hot = keys.filter((k) => k.startsWith('hot.')).length
  return `<section class="fame-board" aria-labelledby="fame-title">
    <header><div><small>ЛИОРА FM　/　ДОСЬЕ УЛИЦ</small><h2 id="fame-title">Список известности</h2></div><button class="ghost" data-act="dossier-back">${icon('back')} Назад</button></header>
    <div class="fame-layout"><div><h3>Рейтинг　/　${models[car].name}</h3>
      <ol>${entries.map((e, i) => (e.i < 0 ? `<li class="fame-own"><span>#${pad(i + 1)}</span><b>${e.name} · ${models[car].name}</b><strong>${score}</strong></li>` : `<li><button data-act="dossier-rival.${e.i}" aria-pressed="${rival === e.i}"><span>#${pad(i + 1)}</span><b>${e.name}</b><strong>${e.score}</strong></button></li>`)).join('')}</ol>
      <h3>Досье твоих машин</h3><nav class="fame-cars" aria-label="Выбор досье машины">${p.cars.map((c) => `<button data-act="dossier-car.${c.id}" aria-pressed="${c.id === car}">${models[c.id].name}${c.id === p.car ? ' · за рулём' : ''}</button>`).join('')}</nav>
    </div><article>
      <small>${tiers[5 - rank]}　/　#${pad(rank)}</small><h3>${models[car].name} · ${score} очк.</h3>
      <p>Заезд с бонусной целью: ${tickets}　·　Уровень отрыва: ${escape}/5　·　Адреналин: ${hot}/2</p>
      <div class="fame-challenge"><small>ЛИЧНОЕ ИСПЫТАНИЕ　/　${d.name}</small><h3>${d.title}</h3><p>${d.goal}</p>
      <progress aria-label="Прогресс испытания" value="${n}" max="${d.target}"></progress><p>${n} / ${d.target} на этой машине　·　${paid ? 'Премия уже получена' : money(d.prize) + ' один раз на профиль'}</p></div>
      <p class="fame-territory"><b>Дуэль за район · ${districts[rival].name}</b><br>${career.controls(rival) ? 'Район захвачен' : career.needsRival(rival) ? 'Вызов открыт: встреча отмечена на карте.' : (career.areaOpen(rival) ? '' : 'Сначала захвати предыдущий район. ') + qualifierTally(career.qualifying(rival))}. Личное испытание и известность машины не заменяют победы в районе.</p>
      <p class="fame-rules">Победа без возврата на трассу даёт отметку; бонусная цель добавляет ещё одну. Городской отрыв и безопасный финиш «Адреналина» тоже приносят очки. Каждая отметка учитывается один раз на машину. Известность не меняет RP, рекорды и владение районами.</p>
    </article>
    ${policeDossier(p, car)}
    </div></section>`
}
