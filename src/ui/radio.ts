import { districts, events } from '../../shared/race'
import { league, styles } from '../../shared/challenges'
import { models } from '../../shared/catalog'
import { pad, icon } from './icons'
import type { Career } from '../career'

const channels = ['87.5', '92.3', '98.8', '103.4']
const intros = [
  [
    'Проверка связи',
    'Слышно? Во время последнего шторма замолчало радио «Лиора». Раньше в два ночи я ставила его на всю диспетчерскую. С тех пор слышу только гудок электрички.',
    'Мы подняли старые ретрансляторы на четырёх частотах. Я отдам тебе первую, если возьмёшь два заезда в Сити.',
  ],
  [
    'Чужой голос',
    'Мика прислала твой позывной. Я дежурю в депо. В полночь из динамика в пустом вагоне донёсся голос Веги. Это он закрыл наш эфир?',
    'В тоннеле и на кольце стоят реле. Собери две отметки на Севере, я попробую открыть канал Иды.',
  ],
  [
    'Позывной сосен',
    'На перевале под соснами я слышу весь город. Знаешь, что странно? Наш передатчик ещё работает. Кто-то перенаправил сигнал на морскую частоту.',
    'Я отправлю координаты в порт, как только за тобой будут два заезда на кряже.',
  ],
  [
    'Последний рейс',
    'Я пустил эфир через порт, когда во время шторма погасли маяки. На рейде стояло девять судов. Город потерял музыку, зато все вернулись.',
    'Теперь у нас есть запасная линия. Покажи, что она держит нагрузку на двух заездах в порту. Сойдёмся на кольце и запустим станцию в два голоса.',
  ],
] as const

const reports = [
  [
    'Квитанция № 41',
    'Вот и первая доставка. Кладу в твой бардачок старую кассету. Там запись последнего эфира перед штормом. Послушай гудок в конце.',
  ],
  [
    'Тень антенны',
    'Ты прошёл как раз под антенной. Слышал щелчок? У меня снова горит одна лампочка на пульте.',
  ],
  ['Вспышка', 'Радары записали импульс с твоей машины. Думала, на этой частоте давно тишина. А там музыка.'],
  [
    'Пятый вагон',
    'Как только ты выехал из тоннеля, в депо заиграли все вагоны разом. Сторож чуть не вызвал подмогу.',
  ],
  [
    'Полный оборот',
    'Кольцо замкнулось. Я поймал позывной маяка среди треска. Зачем Веге понадобился морской канал?',
  ],
  [
    'На слух',
    'Узнаю этот визг. Если сбросишь газ перед дугой и на выходе поймаешь машину рулём, дым ещё долго будет висеть над станцией.',
  ],
  [
    'Воздух',
    'На такой скорости антенну обычно гнёт к крыше. Твоя выдержала. На склоне наконец слышно диспетчерскую Мики.',
  ],
  [
    'В одиночку',
    'Все ушли с частоты, кроме тебя. Я записала шум подложки. Там не помехи, там гудки кораблей.',
  ],
  [
    'Туман рассеялся',
    'Когда я гоняла здесь ралли, мне читали повороты по радио. Сигнал вернулся. Теперь можно проехать перевал хоть с закрытыми глазами. Но ты не пробуй.',
  ],
  [
    'Свет причала',
    'С крана видно весь твой маршрут. По мере того как ты проходил ворота, огни старой линии загорались один за другим.',
  ],
  [
    'Чистая частота',
    'Скорость на радарах есть, помех на портовой частоте нет. На каком бы канале мы ни говорили, моряки нас больше не слышат.',
  ],
  [
    'В эфире Лиора',
    'Пять утра. В приёмнике слышна первая песня с той самой кассеты. Мика подпевает, у Яна гудит целый состав. Ида просит сделать потише.',
    'Оставляю ключи от студии тебе. Теперь решай, куда поедет город.',
  ],
  [
    'Отражения',
    'Над водой горит длинная цепочка огней. Видишь последнюю лампу у причала? Мой отец клянётся, что за ней начинается другой город.',
  ],
  [
    'Стеклянная улица',
    'Твой мотор слышно в оранжереях раньше, чем у станции. Стеклянные крыши отдают звук прямо в депо.',
  ],
  [
    'Над тучами',
    'На вершине есть карман между соснами. Я приезжаю туда в конце смены посмотреть, как внизу зажигаются огни.',
  ],
  [
    'Цвет меди',
    'На Грузовой дуге заработала старая плавильня. После твоего финиша рабочие мигали фарами до самой проходной.',
  ],
] as const

export function transmissions(c: Career) {
  const compose = (area: number, key: string, copy: readonly string[], event?: number) => ({
    area,
    key,
    title: copy[0],
    body: copy.slice(1),
    event,
  })
  const all = [compose(0, 'city.0', intros[0])]
  const wins = [0, 0, 0, 0]
  for (const id of c.p.wins) {
    const a = events[id].area
    all.push(compose(a, 'win.' + id, reports[id], id))
    if (++wins[a] === 2 && a < 3) all.push(compose(a + 1, 'city.' + (a + 1), intros[a + 1]))
  }
  return all.reverse()
}
export function unread(c: Career) {
  return transmissions(c).filter((t) => !c.p.inbox.includes(t.key)).length
}
export function radio(c: Career, idx?: number) {
  const items = transmissions(c)
  const selected = items[idx ?? -1] ?? items.find((t) => !c.p.inbox.includes(t.key)) ?? items[0]
  if (!c.p.inbox.includes(selected.key)) c.p.inbox.push(selected.key)
  const a = selected.area,
    rival = districts[a]
  const target =
    selected.event ?? events.findIndex((e, i) => e.area === a && c.open(i) && !c.p.wins.includes(i))
  return `<div class="title channel-heading"><h2>Эфир</h2><span>${channels[a]} FM　/　<em>${rival.name}</em></span>
    <button class="icon" data-act="career">${icon('back')} К гонкам</button></div>
  <div class="broadcast">
    <nav aria-label="Входящие">${items
      .map(
        (
          t,
          i,
        ) => `<button data-act="read.${i}" class="${t === selected ? 'chosen' : ''} ${!c.p.inbox.includes(t.key) ? 'unread' : ''}">
    <small>${channels[t.area]}　${districts[t.area].rival}</small>${t.title}</button>`,
      )
      .join('')}</nav>
    <article><div class="broadcaster"><div class="radio-bars">${[1, 2, 5, 9, 4, 3, 6, 2, 3, 1].map((n) => `<i style="height:${12 + n * 8}%"></i>`).join('')}</div><h3>${rival.rival}　//　${league[a]}</h3></div>
    <h2>${selected.title}</h2>${selected.body.map((s) => `<p>${s}</p>`).join('')}
    <button class="ghost" data-act="event.${target < 0 ? a * 3 : target}">${target < 0 ? rival.name : events[target].title} ${icon('go')}</button></article>
    <section><h3>Досье　/　${pad(a + 1)}</h3><h2>${rival.rival}</h2><p>${rival.bio}</p>
    <div class="line">Авто<b>${models[rival.car].name}</b></div>
    <div class="line">Стиль<b>${styles[a].style}</b></div>
    <div class="line">Район<b>${c.victories(a)} / ${events.filter((e) => e.area === a).length}</b></div>
    <h3>${c.p.name}　//　Статистика</h3>
    <div class="line">Стартов с итогом<b>${c.p.races}</b></div>
    <div class="line">Доп. цели<b>${c.p.bonuses.length} / ${events.length}</b></div>
    <div class="line">Пробег<b>${(c.p.distance / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} км</b></div>
    <div class="line">Рекорд скорости<b>${c.p.topSpeed} км/ч</b></div>
    <div class="line">Дрифт<b>${c.p.driftBest} очк.</b></div>
    </section>
  </div>`
}
