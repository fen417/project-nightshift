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
  { name: 'Ночная доставка', goal: 'Уложиться в 65 секунд', prize: 900, qualifies: (r) => r.time <= 65 },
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
  { name: 'Чистая линия', goal: 'Пройти оба круга без ударов и возврата', prize: 1600, qualifies: clean },
  {
    name: 'Дымовая завеса',
    goal: 'Набрать 1480 очков в заносах',
    prize: 1500,
    qualifies: (r) => r.score >= 1480,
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
    goal: 'Уложиться в 73 с без ударов и возврата',
    prize: 1800,
    qualifies: (r) => r.time <= 73 && clean(r),
  },
  { name: 'Мимо кранов', goal: 'Уложиться в 71 секунду', prize: 2100, qualifies: (r) => r.time <= 71 },
  {
    name: 'Красная вспышка',
    goal: 'Средняя скорость на радарах от 110 км/ч',
    prize: 2150,
    qualifies: (r) => r.score >= 110,
  },
  {
    name: 'Две частоты',
    goal: 'Оба круга быстрее 95 секунд каждый',
    prize: 3600,
    qualifies: (r) => r.laps.length === 2 && r.laps.every((t) => t < 95),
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
    goal: 'Уложиться в 57 секунд без возврата',
    prize: 2100,
    qualifies: (r) => r.time <= 57 && !r.resets,
  },
  {
    name: 'Докер',
    goal: 'Средняя скорость на радарах от 115 км/ч',
    prize: 2300,
    qualifies: (r) => r.score >= 115,
  },
  {
    name: 'Зелёная волна старта',
    goal: 'Два идеальных повышения передачи',
    prize: 1350,
    qualifies: (r) => (r.drag?.perfect ?? 0) >= 2,
  },
  { name: 'Билет на двоих', goal: 'Выиграть без ударов и возврата', prize: 1900, qualifies: clean },
  {
    name: 'Минута прилива',
    goal: 'Сохранить 15 секунд до отключения',
    prize: 1600,
    qualifies: (r) => r.limit - r.time >= 15,
  },
  { name: 'Белый шум', goal: 'Набрать 3500 очков в заносах', prize: 2100, qualifies: (r) => r.score >= 3500 },
  {
    name: 'Связь с вышкой',
    goal: 'Уложиться в 110 секунд без возврата',
    prize: 2250,
    qualifies: (r) => r.time <= 110 && !r.resets,
  },
  {
    name: 'Нулевая помеха',
    goal: 'Пройти длинный круг без ударов и возврата',
    prize: 3000,
    qualifies: clean,
  },
  { name: 'Отрыв от земли', goal: 'Разогнаться до 205 км/ч', prize: 2350, qualifies: (r) => r.peak >= 205 },
  {
    name: 'Без пересадок',
    goal: 'Пройти круг за 165 секунд без возврата',
    prize: 3200,
    qualifies: (r) => r.time <= 165 && !r.resets,
  },
  {
    name: 'Лётное окно',
    goal: 'Оставить не менее 12 секунд',
    prize: 2450,
    qualifies: (r) => r.limit - r.time >= 12,
  },
  {
    name: 'На грани',
    goal: 'Три идеальных повышения передачи',
    prize: 2700,
    qualifies: (r) => (r.drag?.perfect ?? 0) >= 3,
  },
  { name: 'Без окалины', goal: 'Финишировать без ударов и возврата', prize: 3250, qualifies: clean },
  {
    name: 'Чёрная полоса',
    goal: 'Набрать 2900 очков в заносах',
    prize: 2850,
    qualifies: (r) => r.score >= 2900,
  },
  {
    name: 'К берегу',
    goal: 'Средняя скорость за заезд от 94 км/ч',
    prize: 1700,
    qualifies: (r) => (3.6 * r.event.length) / r.time >= 94,
  },
  {
    name: 'Ночной дозор',
    goal: 'Оставить на таймере 30 секунд',
    prize: 2450,
    qualifies: (r) => r.limit - r.time >= 30,
  },
  {
    name: 'Затяжной спуск',
    goal: 'Набрать 3850 очков в заносах',
    prize: 2700,
    qualifies: (r) => r.score >= 3850,
  },
  {
    name: 'Город за ночь',
    goal: 'Замкнуть большое кольцо без возврата на трассу',
    prize: 7500,
    qualifies: (r) => r.resets === 0,
  },
  { name: 'Витрины целы', goal: 'Выиграть без контактов и возврата', prize: 1200, qualifies: clean },
  { name: 'Свежая отливка', goal: 'Финишировать без возврата на дорогу', prize: 1350, qualifies: r => !r.resets },
  { name: 'Два звонка', goal: 'Оба круга без возврата', prize: 1600, qualifies: r => r.laps.length === 2 && !r.resets },
  { name: 'Первый ряд', goal: 'Выиграть кольцо без контактов', prize: 1500, qualifies: clean },
  { name: 'Почерк мастера', goal: 'Набрать 1800 очков в заносах', prize: 1500, qualifies: r => r.score >= 1800 },
  { name: 'Без опоздания', goal: 'Оставить 8 секунд на таймере', prize: 1300, qualifies: r => r.limit-r.time >= 8 },
  { name: 'Зелёная лампа', goal: 'Два идеальных повышения передачи', prize: 1050, qualifies: r => (r.drag?.perfect ?? 0) >= 2 },
  { name: 'Точное время', goal: 'Второй круг быстрее первого', prize: 4200, qualifies: r => r.laps[1] < r.laps[0] },
  { name: 'Дальний рейс', goal: 'Оба круга без возврата на трассу', prize: 4800, qualifies: r => !r.resets },
  { name: 'Честное пари', goal: 'Выиграть дуэль без ударов и возврата', prize: 4100, qualifies: clean },
  { name: 'Попутный ветер', goal: 'Разогнаться до 190 км/ч', prize: 4300, qualifies: r => r.peak >= 190 },
  { name: 'За час до рассвета', goal: 'Средняя скорость за заезд от 94 км/ч', prize: 2600, qualifies: r => 3.6 * r.event.length / r.time >= 94 },
  { name: 'На эшелоне', goal: 'Средняя скорость за заезд от 105 км/ч', prize: 3100, qualifies: r => 3.6 * r.event.length / r.time >= 105 },
  { name: 'До титров', goal: 'Уложиться в 155 секунд', prize: 2550, qualifies: r => r.time <= 155 },
  { name: 'Без остановок', goal: 'Победить без возврата на трассу', prize: 2900, qualifies: r => !r.resets },
  { name: 'Хрупкая антенна', goal: 'Пройти гонку без ударов и возврата', prize: 3900, qualifies: clean },
  { name: 'На бис', goal: 'Набрать 3200 очков в заносах', prize: 2400, qualifies: r => r.score >= 3200 },
  { name: 'Боковой ветер', goal: 'Набрать 3900 очков в заносах', prize: 2800, qualifies: r => r.score >= 3900 },
  { name: 'Уйти от погони', goal: 'Выиграть выбывание без ударов и возврата', prize: 3250, qualifies: clean },
  { name: 'Без помех', goal: 'Финишировать без возврата на трассу', prize: 2750, qualifies: r => !r.resets },
  { name: 'Под софитами', goal: 'Средняя скорость на радарах от 79 км/ч', prize: 1850, qualifies: r => r.score >= 79 },
  { name: 'На отражении', goal: 'Пройти последний радар быстрее 115 км/ч', prize: 2150, qualifies: r => (r.traps.at(-1) ?? 0) > 115 },
  { name: 'Раньше срока', goal: 'Оставить на таймере 20 секунд', prize: 2900, qualifies: r => r.limit - r.time >= 20 },
  { name: 'Полный сигнал', goal: 'Оставить на таймере 18 секунд', prize: 2400, qualifies: r => r.limit - r.time >= 18 },
  { name: 'Между рядов', goal: 'Идеальный старт и два идеальных повышения передачи', prize: 2100,
    qualifies: r => !!r.drag?.launch && r.drag.perfect >= 2 },
  // Northern meetings, in the same order as their permanent event IDs.
  { name: 'На одном дыхании', goal: 'Подняться на гребень за 100 секунд', prize: 1800, qualifies: r => r.time <= 100 },
  { name: 'Точно в такт', goal: 'Два идеальных повышения передачи', prize: 1450, qualifies: r => (r.drag?.perfect ?? 0) >= 2 },
  { name: 'Знакомая тропа', goal: 'Второй круг быстрее первого', prize: 2600, qualifies: r => r.laps[1] < r.laps[0] },
  { name: 'Снежный ком', goal: 'Набрать 2500 очков в заносах', prize: 1950, qualifies: r => r.score >= 2500 },
  { name: 'Запас света', goal: 'Оставить на таймере 15 секунд', prize: 1650, qualifies: r => r.limit - r.time >= 15 },
  { name: 'Уверенный приём', goal: 'Оставить на таймере 18 секунд', prize: 1950, qualifies: r => r.limit - r.time >= 18 },
  { name: 'До последней сосны', goal: 'Выиграть без возврата на трассу', prize: 2350, qualifies: r => !r.resets },
  { name: 'Вспышка вдали', goal: 'Средняя скорость на радарах от 115 км/ч', prize: 1900, qualifies: r => r.score >= 115 },
  { name: 'Сквозь поток', goal: 'Средняя скорость за заезд от 105 км/ч', prize: 2550, qualifies: r => 3.6 * r.event.length / r.time >= 105 },
  { name: 'Без касаний', goal: 'Выиграть дуэль без ударов и возврата', prize: 2500, qualifies: clean },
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
