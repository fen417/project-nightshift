import { danger } from '../../shared/police/heat'
import { policeRecord, wantedVehicle } from '../policeCareer'
import { claimedPoliceMilestones, policeMilestoneProgress, policeMilestones } from '../policeMilestones'
import type { Profile } from '../profiles/codec'
import { models } from '../../shared/catalog'
import { icon, money } from './icons'

const numbers = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 0})
const format = (points: number) => numbers.format(Math.floor(points))
const labels = ['Чистая история', 'Патруль', 'Перехват', 'Таран', 'Стрела', 'Рубеж']
const heatBars = (tier: number) =>
  `<span class="dossier-heat" role="img" aria-label="Опасность машины ${tier} из 5">${Array.from({ length: 5 }, (_, i) => `<i class="${i < tier ? 'on' : ''}"></i>`).join('')}</span>`
const rating = (p: Profile, car: number) =>
  wantedVehicle(p) === car ? p.wanted : policeRecord(p, car).heat

export function policeCompact(p: Profile, car: number, garage = false) {
  const record = policeRecord(p, car)
  const heat = rating(p, car)
  const tier = danger(heat)
  const option = p.cars.some(c => c.id !== car && danger(policeRecord(p, c.id).heat) < tier)
  const active = wantedVehicle(p)
  const hint = active !== undefined
    ? 'Незавершённая погоня на ' + models[active].name + ' · опасность ' + danger(p.wanted) + '. Сначала завершите её.'
    : garage
    ? option
      ? 'В гараже есть машина с меньшей опасностью. У оставленных в гараже машин она снижается быстрее.'
      : 'Полиция запоминает машину. Чтобы снизить опасность, проедьтесь спокойно или смените авто.'
    : 'Личные поручения и награды за отрыв — в досье. Боунти не открывает дуэли районов.'
  return `<div class="police-compact" data-tier="${tier}">
    <div><small>ОПАСНОСТЬ</small><strong>${tier}/5 ${heatBars(tier)}</strong></div>
    <div><small>БОУНТИ · ОЧКИ</small><b>${format(record.bounty)}</b></div>
    <p>${garage && active === undefined && !p.cars.some(c => c.id === car) ? 'Полиция ещё не знает эту машину.' : hint}</p>
  </div>`
}

export function policeDossier(p: Profile, car: number) {
  const record = policeRecord(p, car)
  const heat = rating(p, car)
  const tier = danger(heat)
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
  return `<section class="police-dossier" data-tier="${tier}" aria-label="Опасность машины">
    <header><div><small>ОПАСНОСТЬ · ОТВЕТ ПОЛИЦИИ</small><h3>${labels[tier]}</h3></div><strong>${tier}/5 ${heatBars(tier)}</strong></header>
    <div class="police-data"><div><small>Боунти</small><strong>${format(record.bounty)}</strong><small>очки, не деньги</small></div>
      <div><small>Пик завершённых погонь</small><strong>${record.highest}/5</strong></div>
      <div><small>Отрывы / задержания</small><strong>${record.escapes} / ${record.arrests}</strong></div>
      <div><small>Серия отрывов</small><strong>${record.streak}</strong></div>
    </div>
    ${active !== undefined ? `<p class="police-switch-note">Активная погоня · ${models[active].name} · опасность ${danger(p.wanted)}. Смена машины доступна после завершения.</p>` : ''}
    <p class="fame-rules">Опасность растёт на глазах у полиции. После отрыва машина сохраняет свою оценку. Спокойная езда снижает её, а задержание обнуляет. Пока вы за рулём, остальные машины в гараже теряют опасность быстрее.</p>
    <div class="police-milestone-head"><h3>Личные поручения</h3><b>${claimed.size}/${policeMilestones.length}</b></div>
    ${cards}
    <p class="fame-rules">Премии выдаются только после успешного отрыва, один раз на весь профиль. Боунти накапливается как статистика. Эти цели не засчитываются в квалификацию за район.</p>
  </section>`
}
