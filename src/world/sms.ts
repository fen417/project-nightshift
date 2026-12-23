import { kings } from '../../shared/streetKings'
import { districts, events, finale } from '../../shared/race'
import { Career } from '../career'
import { starts, type Place } from './venues'

const firstWin = [
  'На финише у меня в наушниках щёлкнуло реле. Твой датчик жив! Нужна победа на другой трассе в Сити, чтобы открыть первый канал.',
  'Ян пустил сигнал по тоннелю. На записи слышно, как кто-то зовёт Вегу. Выиграй ещё один заезд на Севере, и мы поймём, откуда шёл вызов.',
  'Ида записала три гудка. Такие подают в тумане с корабля. Возьми ещё одну трассу на кряже, она вычислит причал.',
  'Первая проверка чистая. Ни единой помехи на морской частоте! Ещё одна победа в порту, и Вега выйдет на старт.',
]
const capture = [
  'Сити твой. На 87,5 поймала пару секунд той самой кассеты. Дальше за сигнал отвечает Ян из депо. Я скинула ему твой номер.',
  'Северная линия наша. Ян узнал голос Веги, но в порту молчат. Ида с кряжа обещала поднять антенну, если возьмёшь две разные трассы и обгонишь её хотя бы раз.',
  'Кряж у нас. Ида нашла передатчик в Порту Оникс. В ночь шторма Вега отдал наш эфир девяти судам, которые шли к берегу без маяков. Сейчас у него есть запасной канал.',
  'Есть четвёртая частота! Вега ждёт на кольце. Два круга, вы вдвоём. Если обгонишь его до рассвета, тебе выбирать первую песню.',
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
      'Я видела финиш. С первого раза тут мало кто справляется. Можешь попробовать снова или выбрать любую другую трассу Сити.',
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
            : n === 4
              ? 'Четвёртая победа! Ребята из команды «' +
                districts[a].name +
                '» попросили ещё одну запись твоего финиша.'
              : n === 5
                ? 'Пять из восьми. Ещё три заезда, и у меня будет полная сторона кассеты.'
                : n === 6
                  ? 'Я отмечаю каждый финиш на бумажной карте. В этом районе осталось два пустых кружка.'
                  : n === 7
                    ? 'В районе «' +
                      districts[a].name +
                      '» остался один старт. Оставлю магнитофон включённым.'
                    : 'Все восемь заездов в районе «' +
                      districts[a].name +
                      '» твои. На частоте уже спорят, кто сможет побить твой результат.'
    if (id === finale)
      line =
        'Слышишь? Это наша кассета. Вега передал мне микрофон, а я впервые за месяц не знаю, что сказать. Давай просто дослушаем песню. Ты вернул городу ночной эфир.'
    if (history.p.wins.length === events.length)
      line +=
        (id === finale ? ' ' : '\n') +
        'Тридцать две победы! Я собрала для тебя плёнку со всех финишей. Подписала «Первая смена». Спасибо, что ответил на моё первое сообщение.'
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
