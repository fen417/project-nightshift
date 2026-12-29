import { qualifierTally } from '../careerKings'
import { kings } from '../../shared/streetKings'
import { districts, events, finale, optionalRace } from '../../shared/race'
import { Career } from '../career'
import { starts, type Place } from './venues'

const firstWin = [
  'На финише у меня в наушниках щёлкнуло реле. Твой датчик жив!',
  'Ян пустил сигнал по тоннелю. На записи слышно, как кто-то зовёт Вегу.',
  'Ида записала три гудка. Такие подают в тумане с корабля.',
  'Первая проверка чистая. Ни единой помехи на морской частоте!',
]
const capture = [
  'Сити твой. На 87,5 поймала пару секунд той самой кассеты. Дальше за сигнал отвечает Ян из депо. Я скинула ему твой номер.',
  'Северная линия наша. Ян узнал голос Веги, но в порту молчат. Ида с кряжа обещала поднять антенну, если выиграешь шесть разных стартов, минимум два с соперниками, а затем её дуэль.',
  'Кряж у нас. Ида нашла передатчик в Порту Оникс. В ночь шторма Вега отдал наш эфир девяти судам, которые шли к берегу без маяков. Сейчас у него есть запасной канал.',
  'Четвёртая частота наша. Из порта передают чистый звук, можно возвращать «Лиору» в эфир.',
]
const bonus = [
  'Курьеры в Сити придумали тебе позывной. Запишу его на коробке с кассетой. Теперь твою машину узнают по звуку.',
  'Ян записал, как поезд проходит по мосту в момент твоего финиша. Будет заставка для ночного эфира.',
  'Ида передала мне запись ветра в соснах. Слышно, как твой мотор уходит вниз по серпантину. Оставлю этот кусок в начале песни.',
  'Вега нашёл старый микрофон диспетчерской. На нём твои инициалы. Я думала, его унесло водой.',
]
export interface Message {
  key: string
  text: string
  target?: Place
  reply?: string
  title: string
}
const hello = (c: Career) =>
  `${c.p.name}, это Мика из диспетчерской. Помнишь нашу ночную передачу? После шторма «Лиора» молчит. На рассвете станцию закроют, если мы не вернём сигнал.`

export function messages(c: Career): Message[] {
  // Reconstruct the conversation in the actual order of first victories.
  // Old saves get the same story without modifying race progression.
  const history = new Career({ ...c.p, wins: [], crowns: [] })
  const thread: Message[] = []
  const add = (key: string, text: string, title: string, immediate?: Place) => {
    const target = immediate ?? (history.p.wins.length < events.length ? starts[history.next] : undefined)
    const sent = c.p.smsRoutes.find((k) => k.startsWith(key + '-'))
    const ack = sent ? starts[Number(sent.slice(key.length + 1))] : undefined
    thread.push({
      key,
      title,
      text,
      target,
      reply: ack ? 'Я в деле. Еду на «' + ack.label + '».' : undefined,
    })
  }
  add('call', hello(c), 'Ночная смена')
  if (c.p.races > 0 && !c.p.wins.length)
    add(
      'retry',
      'Я видела финиш. С первого раза тут мало кто справляется. Можешь попробовать снова или выбрать другую открытую трассу.',
      'Ещё круг',
      c.open(c.p.selected) ? starts[c.p.selected] : undefined,
    )
  for (const id of c.p.wins) {
    const e = events[id]
    if (!e) continue
    history.p.wins.push(id)
    const stamps = c.p.crowns.filter(q=>q.after === history.p.wins.length)
    history.p.crowns.push(...stamps.filter(q => q.inherited || q.area===3))
    const a = e.area,
      n = history.victories(a)
    let line =
      history.needsRival(a)
        ? 'Теперь победи лидера района в отдельной дуэли «' + kings[a].title + '». Я отметила место встречи.'
        : history.captureEvent(a) === id
          ? capture[a]
          : n === 1
            ? firstWin[a]
            : n === 3
              ? bonus[a]
              : history.controls(a)
                ? 'Ещё один финиш записан на кассету района «' + districts[a].name + '».'
                : 'Финиш отмечен. Для вызова нужны шесть разных побед, минимум две с соперниками.'
    if (!history.controls(a) && !history.needsRival(a)) line += ' ' + qualifierTally(history.qualifying(a)) + '.'
    if (e.lumen) line = 'Результат заезда «' + e.title + '» записан в Люмене. Это открытая серия вне борьбы за районы.'
    if (e.north) line = 'Победа в заезде «' + e.title + '» записана в серии «Северный бор». Лесные заезды идут вне зачёта районов.'
    if (id === finale)
      line =
        'Слышишь? Это наша кассета. Вега передал мне микрофон, а я впервые за месяц не знаю, что сказать. Давай просто дослушаем песню. Ты вернул городу ночной эфир.'
    if (!optionalRace(e) && events.every((race, i) => optionalRace(race) || history.p.wins.includes(i)))
      line +=
        (id === finale ? ' ' : '\n') +
        'Все районные заезды выиграны! Я собрала для тебя плёнку со всех финишей. Подписала «Первая смена». Спасибо, что ответил на моё первое сообщение.'
    add('win' + id, line, e.title)
    for (const stamp of stamps.filter(q=>!q.inherited && q.area<3)) {
      history.p.crowns.push(stamp)
      add('boss'+stamp.area, capture[stamp.area] + ' В гараже тебя ждёт комплект «'+kings[stamp.area].reward+'».', 'Частота открыта · '+districts[stamp.area].rival)
    }
  }
  return thread
}
export class Phone {
  readonly thread
  readonly latest
  private sent = false
  private due = 1.88
  until = 0
  constructor(
    readonly career: Career,
    private save: () => void,
  ) {
    this.thread = messages(career)
    this.latest = this.thread.at(-1)!
    this.sent = career.p.smsSeen.includes(this.latest.key) || !this.unread
  }
  get unread() {
    return !this.career.p.smsRead.includes(this.latest.key)
  }
  get target() {
    return this.latest.target
  }
  get preview() {
    const first = this.latest.key === 'call'
    return first
      ? this.career.p.name +
          ', это Мика. До рассвета у нас есть шанс вернуть «Лиору». Пришлю точку первого старта.'
      : this.latest.text
  }
  tick(t: number, quiet: boolean) {
    if (!quiet) {
      if (t < this.until) this.until = 0
      if (!this.sent) this.due = t + 1.55
      return false
    }
    if (!this.sent && t >= this.due) {
      this.sent = true
      this.until = t + 9.7
      this.career.p.smsSeen.push(this.latest.key)
      this.save()
      return true
    }
    return false
  }
  read() {
    this.sent = true
    this.until = 0
    if (this.unread) {
      this.career.p.smsRead = this.thread.map((m) => m.key)
      this.save()
    }
  }
  respond() {
    const q = this.latest,
      p = this.career.p
    if (!q.target) return
    const key = q.key + '-' + q.target.id
    if (!p.smsRoutes.includes(key)) p.smsRoutes.push(key)
    q.reply = 'Я в деле. Еду на «' + q.target.label + '».'
    this.read()
    this.save()
  }
}
