import { districts, events, finale, type Event } from './race'
import { stock, type Build } from './catalog'
import { ring } from './roads'

// Home markers reuse existing streets. Supplemental district matches are deliberately
// not entries in the public event array: network invitations and record IDs stay stable.
export const kings = [
  {
    id: 'crew-mika',
    anchor: 0,
    title: 'Последняя доставка',
    reward: 'Неон',
    color: '#146e76',
    accent: '#ffd36e',
    plate: '875 FM',
    story:
      'В ночь шторма Мика развозила по тёмным кварталам батареи для приёмников. На панели до сих пор лежит последняя неотправленная квитанция.',
    line: 'Последний заказ мой. Посмотрим, кто доставит кассету раньше.',
  },
  {
    id: 'crew-yan',
    anchor: 4,
    title: 'После последнего поезда',
    reward: 'Рельс',
    color: '#a92c32',
    accent: '#edce9d',
    plate: 'DEPO 02',
    story:
      'Ян вернул голос старому депо: присоединил свой приёмник к динамикам вагонов. Полосы на машине повторяют окраску последнего ночного состава.',
    line: 'Поезд ушёл. До первой смены линия наша.',
  },
  {
    id: 'crew-ida',
    anchor: 30,
    title: 'Между двумя вышками',
    reward: 'Перевал',
    color: '#e2d7b1',
    accent: '#3c6757',
    plate: 'HILL 03',
    story:
      'После своей последней раллийной зимы Ида осталась при горном ретрансляторе. Вместо стенограммы у неё теперь журнал погоды, но каждую шпильку она всё ещё помнит.',
    line: 'Первый спуск за мной. На втором я проверю твою траекторию.',
  },
  {
    id: 'crew-vega',
    anchor: finale,
    title: events[finale].title,
    reward: 'Литейная',
    color: '#292a40',
    accent: '#ea9434',
    plate: 'ONYX 09',
    story:
      'Когда погас фарватер, Вега отдал городскую частоту девяти судам. Ключ от студии он возит с собой, пока кто-нибудь не докажет, что может принять ночную смену.',
    line: 'На этот раз маяки не погаснут. Кто первым вернётся, ставит первую пластинку.',
  },
] as const

export const crownEvents: Event[] = kings.map((k, area) => {
  const from = events[k.anchor]
  // Keep Yan's original challenge and its leaderboard when the public
  // circuit at the depot takes a new route.
  const route = area === 1 ? ring : from.route ?? ring
  return area === 3
    ? { ...from, crown: true }
    : {
        area,
        title: k.title,
        crown: true,
        kind: 'duel',
        route,
        start: area === 1 ? 677 : from.start,
        length: Math.min(from.length, [1100, 1280, 1120][area]),
        target: 0,
        reward: [4500, 5600, 7200][area],
      }
})
export function signatureCar(area: number, b: Build = stock(districts[area].car)) {
  const king = kings[area]
  Object.assign(b, {
    aero: area + 2,
    layers: [
      {
        motif: area,
        color: king.accent,
        slide: [0, -2, 1, 0][area],
        rise: 0,
        size: 2,
        angle: [-1, 0, 1, 0][area],
      },
    ],
    paint: king.color,
    accent: king.accent,
    plate: king.plate,
    vinyl: [2, 1, 3, 1][area],
    finish: [0, 1, 1, 2][area],
    front: [1, 2, 1, 2][area],
    rear: [0, 1, 1, 2][area],
    skirts: [1, 2, 0, 1][area],
    hood: [0, 2, 1, 2][area],
    wing: [1, 0, 1, 2][area],
    roof: area === 2 ? 1 : 0,
    rims: [1, 2, 2, 1][area],
    sticker: [1, 2, 2, 3][area],
    body: area > 0 ? 1 : 0,
    height: area === 2 ? 0 : 1,
  })
  return b
}
// A metre-driven score, not a wall-clock accumulation. The leader's high water
// mark prevents farming points by idling, reversing, or resetting across a gate.
export class MountainMatch {
  phase: 1 | 2 = 1
  earned = 0
  bank = 0
  gap = 0
  lostFor = 0
  passedFor = 0
  private furthest = 0
  firstTime = 0
  firstSplits: number[] = []
  leadStart = 11
  finishReason = ''
  update(leader: number, chaser: number, end: number, dt: number, finished: boolean) {
    this.gap = leader - chaser
    this.lostFor = this.gap > 115 ? this.lostFor + dt : 0
    this.passedFor = this.gap < -25 ? this.passedFor + dt : 0
    const travelled = Math.max(0, Math.min(end, leader) - Math.max(this.leadStart, this.furthest))
    this.furthest = Math.max(this.furthest, leader)
    this.earned += travelled * Math.max(0, Math.min(1, 1 - Math.max(0, this.gap) / 115))
    if (this.lostFor >= 4) return 'lost' as const
    if (this.passedFor >= 4) {
      // A sustained pass earns full credit for the remaining course.
      this.earned += Math.max(0, end - this.furthest)
      return 'pass' as const
    }
    return finished ? ('finish' as const) : undefined
  }
  swap(time: number) {
    this.phase = 2
    this.firstTime = time
    this.bank = this.earned
    this.furthest = this.leadStart
    this.earned = 0
    this.gap = this.leadStart
    this.lostFor = this.passedFor = 0
  }
}
