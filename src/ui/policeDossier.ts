import { policeRecord, wantedVehicle, type PoliceRecord } from '../policeCareer'
import { claimedPoliceMilestones, policeMilestoneProgress, policeMilestones } from '../policeMilestones'
import type { Profile } from '../profiles/codec'
import { models } from '../../shared/catalog'
import { icon, money } from './icons'

export const wantedTier = (heat: number) => heat > 0 ? Math.min(5, 1 + Math.floor(heat / 100)) : 0
const numbers = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 0})
const format = (points: number) => numbers.format(Math.floor(points))
const labels = ['Вне ориентировки', 'Местный розыск', 'Известный нарушитель', 'Активный розыск', 'Особый розыск', 'Высший приоритет']
const heatBars = (tier: number) =>
  `<span class="dossier-heat" role="img" aria-label="Розыск машины ${tier} из 5">${Array.from({ length: 5 }, (_, i) => `<i class="${i < tier ? 'on' : ''}"></i>`).join('')}</span>`
export const policeHUDLabel = (record: PoliceRecord) =>
  `Розыск авто ${wantedTier(record.heat)}/5 · Боунти ${format(record.bounty)}`

// Shared compact summary for car shopping and the route card. The persistent
// tier belongs to the selected build; it is NOT the current live dispatch.
export function policeCompact(p: Profile, car: number, garage = false) {
  const record = policeRecord(p, car)
  const tier = wantedTier(record.heat)
  const option = p.cars.some(c => c.id !== car && wantedTier(policeRecord(p, c.id).heat) < tier)
  const active = wantedVehicle(p)
  const hint = active !== undefined
    ? 'Незавершённая погоня на ' + models[active].name + ' · уровень ' + wantedTier(p.wanted) + '. Сначала завершите её.'
    : garage
    ? option
      ? 'В гараже есть машина с меньшим розыском. Пока ездите на другой, розыск этого авто снижается быстрее.'
      : 'Розыск хранится по машине. Покраска и ремонт не стирают её досье.'
    : 'Личные поручения и награды за отрыв — в досье. Боунти не открывает дуэли районов.'
  return `<div class="police-compact" data-tier="${tier}">
    <div><small>РОЗЫСК МАШИНЫ</small><strong>${tier}/5 ${heatBars(tier)}</strong></div>
    <div><small>БОУНТИ · ОЧКИ</small><b>${format(record.bounty)}</b></div>
    <p>${garage && active === undefined && !p.cars.some(c => c.id === car) ? 'У новой машины нет истории розыска.' : hint}</p>
  </div>`
}

export function policeDossier(p: Profile, car: number) {
  const record = policeRecord(p, car)
  const tier = wantedTier(record.heat)
  const active = wantedVehicle(p)
  const claimed = claimedPoliceMilestones(p)
  const cards = policeMilestones.map(m => {
    const paid = claimed.has(m.id)
    const here = record.milestones.includes(m.id)
    const current = paid ? m.target : policeMilestoneProgress(m.id, record)
    return `<div class="police-milestone ${paid ? 'claimed' : ''}" data-milestone="${m.id}">
      <div><small>${m.leader} · ЛИЧНОЕ ПОРУЧЕНИЕ</small><strong>${m.title}</strong><p>${m.goal}</p></div>
      <progress aria-label="${m.title}" value="${current}" max="${m.target}"></progress>
      <div class="police-reward"><b>${paid ? icon('check') + (here ? 'Получено на этой машине' : 'Получено на профиле') : format(current) + ' / ' + format(m.target)}</b>
        <span>${money(m.credits)} · +${m.rep} RP</span></div>
    </div>`
  }).join('')
  return `<section class="police-dossier" data-tier="${tier}" aria-label="Личный розыск">
    <header><div><small>ОРИЕНТИРОВКА · ЛИЧНЫЙ РОЗЫСК</small><h3>${labels[tier]}</h3></div><strong>${tier}/5 ${heatBars(tier)}</strong></header>
    <div class="police-exposure"><progress aria-label="Накопленный розыск" value="${record.heat}" max="499"></progress><small>${record.heat > 0 && record.heat < 1 ? '&lt;1' : format(record.heat)} / 499</small></div>
    <div class="police-data"><div><small>Боунти</small><strong>${format(record.bounty)}</strong><small>очки, не деньги</small></div>
      <div><small>Пик завершённых погонь</small><strong>${record.highest}/5</strong></div>
      <div><small>Отрывы / задержания</small><strong>${record.escapes} / ${record.arrests}</strong></div>
      <div><small>Серия отрывов</small><strong>${record.streak}</strong></div>
    </div>
    ${active !== undefined ? `<p class="police-switch-note">Активная погоня · ${models[active].name} · уровень ${wantedTier(p.wanted)}. Смена машины доступна после завершения.</p>` : ''}
    <p class="fame-rules">У каждой машины свой розыск, боунти и серия. Розыск падает с пройденным путём, быстрее у машин, оставленных в гараже. Внешний тюнинг не обнуляет историю.</p>
    <div class="police-milestone-head"><h3>Личные поручения</h3><b>${claimed.size}/${policeMilestones.length}</b></div>
    ${cards}
    <p class="fame-rules">Премии выдаются только после успешного отрыва, один раз на весь профиль. Боунти копится, но не тратится; эти цели не засчитываются в квалификацию за район.</p>
  </section>`
}
