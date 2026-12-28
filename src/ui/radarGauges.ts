import { danger } from '../../shared/police/heat'
import type { Car } from '../../shared/physics'
import { nitroRules } from '../../shared/vehicle/nitro'
import './radarGauges.css'

function arc(id: string, label: string, path: string, symbol: string, max: number) {
  const ticks =
    id === 'danger'
      ? [-36, -12, 12, 36]
          .map(
            (deg) =>
              `<path d="M-17 100h10" transform="rotate(${deg} 100 100)" stroke="#041222" stroke-width="3"/>`,
          )
          .join('')
      : ''
  return `<div id="${id}" class="radar-gauge" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="${max}">
    <svg viewBox="0 0 200 200" aria-hidden="true" fill="none">
      <path d="${path}" stroke="#041222" stroke-width="14"/>
      <path d="${path}" stroke="#32475a" stroke-width="8"/>
      <path d="${path}" class="arc-fill" pathLength="100" stroke="currentColor" stroke-width="8"/>
      ${ticks}
    </svg>
    <span><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${symbol}"/></svg><strong></strong></span>
  </div>`
}

export function radarGauges() {
  return (
    arc(
      'danger',
      'Опасность',
      'M44 197a112 112 0 0 1 0-194',
      'M9 1c3 6-6 9-6 14a9 9 0 0 0 18 0c0-4-2-6-4-8 0 3-1 4-2 5 1-5-2-9-6-11zm3 12c0 3 3 4 3 6a3 3 0 0 1-6 0c0-2 2-4 3-6z',
      5,
    ) + arc('nitro', 'Запас нитро', 'M156 197a112 112 0 0 0 0-194', 'M13 1 3 14h7l-1 9 12-14h-8l3-8z', 100)
  )
}

export function updateGauges(car: Car, heat: number) {
  const risk = document.getElementById('danger')!
  const level = danger(heat)
  // The digit identifies the current division. The arc advances within it.
  const fill = level >= 5 ? 100 : level ? Math.max(2, Math.floor(heat) / 5) : 0
  if (risk.dataset.fill !== String(fill)) {
    risk.dataset.fill = String(fill)
    risk.style.setProperty('--empty', String(100 - fill))
    risk.querySelector('strong')!.textContent = String(level)
    risk.setAttribute('aria-valuenow', String(level))
    risk.dataset.level = String(level)
  }
  const gauge = document.getElementById('nitro')!
  const percent = Math.round(car.nitroCharge * 100)
  const status = car.nitroActive
    ? 'Тяга'
    : car.nitroHeld && car.speed < nitroRules.minimumSpeed
      ? 'От 30 км/ч'
      : car.nitroHeld && car.nitroCharge < nitroRules.startCharge
        ? 'Отпусти кнопку'
        : car.nitroHeld
          ? 'Газ без тормоза'
          : car.nitroCharge >= 1
            ? 'Готово'
            : car.nitroDelay > 0
              ? 'Пауза ' + Math.ceil(car.nitroDelay) + ' с'
              : car.speed < nitroRules.minimumSpeed
                ? 'От 30 км/ч'
                : 'Заряд'
  const label = percent + '% · ' + status
  if (gauge.dataset.label === label) return
  gauge.dataset.label = label
  gauge.querySelector('strong')!.textContent = percent + '%'
  gauge.setAttribute('aria-valuenow', String(percent))
  gauge.setAttribute('aria-valuetext', label)
  gauge.style.setProperty('--empty', String(100 - percent))
  gauge.classList.toggle('on', car.nitroActive)
  gauge.classList.toggle('waiting', !car.nitroActive && car.nitroHeld)
}
