import type { Run } from './race'

export interface BonusGoal {
  name: string
  goal: string
  prize: number
  qualifies: (r: Run) => boolean
}
const clean = (r: Run) => r.hits === 0 && r.resets === 0
// Indexed by event id. Every bonus requires a win and is awarded once per profile.
export const challenges: BonusGoal[] = [
  { name: 'Хрупкий груз', goal: 'Без ударов и возврата на трассу', prize: 800, qualifies: clean },
  { name: 'Ночная доставка', goal: 'Уложиться в 48 секунд', prize: 900, qualifies: (r) => r.time <= 48 },
  {
    name: 'В фокусе',
    goal: 'Пройти последний радар быстрее 120 км/ч',
    prize: 1000,
    qualifies: (r) => (r.traps.at(-1) ?? 0) > 120,
  },
  {
    name: 'Запасной выход',
    goal: 'Оставить не менее 10 секунд',
    prize: 1200,
    qualifies: (r) => r.limit - r.time >= 10,
  },
  { name: 'Чистая линия', goal: 'Пройти круг без ударов и возврата', prize: 1600, qualifies: clean },
  {
    name: 'Дымовая завеса',
    goal: 'Набрать 850 очков в заносах',
    prize: 1500,
    qualifies: (r) => r.score >= 850,
  },
  { name: 'В отсечку', goal: 'Разогнаться до 175 км/ч', prize: 1800, qualifies: (r) => r.peak >= 175 },
  {
    name: 'Без права на ошибку',
    goal: 'Выиграть выбывание без возврата',
    prize: 1900,
    qualifies: (r) => r.resets === 0,
  },
  {
    name: 'Сухая траектория',
    goal: 'Уложиться в 53 с без ударов и возврата',
    prize: 1800,
    qualifies: (r) => r.time <= 53 && clean(r),
  },
  { name: 'Мимо кранов', goal: 'Уложиться в 44 секунды', prize: 2100, qualifies: (r) => r.time <= 44 },
  {
    name: 'Красная вспышка',
    goal: 'Средняя скорость на радарах от 124 км/ч',
    prize: 2150,
    qualifies: (r) => r.score >= 124,
  },
  {
    name: 'Две частоты',
    goal: 'Оба круга быстрее 76 секунд каждый',
    prize: 3600,
    qualifies: (r) => r.laps.length === 2 && r.laps.every((t) => t < 76),
  },
  { name: 'Чистый причал', goal: 'Без ударов и возврата на трассу', prize: 1250, qualifies: clean },
  {
    name: 'Садовый экспресс',
    goal: 'Сохранить 9 секунд до отключения',
    prize: 1500,
    qualifies: (r) => r.limit - r.time >= 9,
  },
  {
    name: 'Альпинист',
    goal: 'Уложиться в 41 секунду без возврата',
    prize: 2100,
    qualifies: (r) => r.time <= 41 && !r.resets,
  },
  {
    name: 'Докер',
    goal: 'Средняя скорость на радарах от 115 км/ч',
    prize: 2300,
    qualifies: (r) => r.score >= 115,
  },
]
export const styles = [
  { style: 'Позднее торможение', pace: 1.016, brake: 1.14, apex: 0.41, hand: 0 },
  { style: 'Короткий занос', pace: 1.035, brake: 1.02, apex: 0.62, hand: 0.27 },
  { style: 'Широкая дуга', pace: 1.013, brake: 0.91, apex: -0.36, hand: 0 },
  { style: 'Ранний газ', pace: 1.021, brake: 1.08, apex: 0.64, hand: 0 },
]
export const league = ['Курьеры Сити', 'Северный состав', 'Горный патруль', 'Маяки Оникса']
export const aliases = ['Мика', 'Ян', 'Ида', 'Вега']
export const scratched = ['Сэм', 'Оник', 'Кит', 'Соль', 'Айк', 'Рафа', 'Оса', 'Эль']
export function driverName(area: number, index: number) {
  return index === 1 ? aliases[area] : scratched[2 * area + index - 2]
}
