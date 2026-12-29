import { events, firstNorthEvent, kinds } from '../../shared/race'
import { structures, structureNames } from '../../shared/police/sites'
import { entrance, facilities, hideouts } from '../../shared/curbs'
import { roads, type Pose } from '../../shared/roads'
import { northLandmarks } from '../../shared/northLandmarks'
import { closest, type Address } from '../../shared/roadGraph'

export type Category = 'race' | 'shop' | 'station' | 'job' | 'pin' | 'landmark' | 'hideout' | 'breaker'
export interface Place extends Address {
  kind: Category
  id: number
  label: string
  detail: string
  point: Pose
}
export interface Contract {
  name: string
  cargo: string
  route: number[]
  time: number
  pay: number
  fragile?: boolean
}
// Stable numbers refer to service stops in shared/curbs.ts.
export const contracts: Contract[] = [
  {
    name: 'Утренняя почта',
    cargo: 'Забери плёнку в депо и отвези в мастерскую Мики.',
    route: [4, 1],
    time: 74,
    pay: 1350,
  },
  {
    name: 'До первой звезды',
    cargo: 'Передай аккумулятор дежурной смене на спуске.',
    route: [1, 9],
    time: 84,
    pay: 1800,
  },
  {
    name: 'За облаками',
    cargo: 'Вези лампу в противотуманный маяк без ударов.',
    route: [6, 2],
    time: 116,
    pay: 2600,
    fragile: true,
  },
  {
    name: 'Ночной паром',
    cargo: 'Сначала забери ключи на набережной. Потом успей на погрузку.',
    route: [5, 3, 7],
    time: 157,
    pay: 3100,
  },
  {
    name: 'Тихий двор',
    cargo: 'Заедь за сменой механиков и довези их в Старый сад.',
    route: [7, 0, 8],
    time: 176,
    pay: 3400,
  },
  {
    name: 'Связь с портом',
    cargo: 'Развези три блока связи. Не повреди аппаратуру.',
    route: [8, 4, 5, 7],
    time: 234,
    pay: 4900,
    fragile: true,
  },
  {
    name: 'Огни на воде',
    cargo: 'Привези новые швартовы из Вишнёвого сада в мастерскую у причала.',
    route: [8, 10],
    time: 81,
    pay: 1950,
  },
  {
    name: 'Смена караула',
    cargo: 'Забери наладчика на Грузовой дуге и отвези на север, к заправке «Лотос».',
    route: [12, 11],
    time: 98,
    pay: 2450,
  },
  {
    name: 'Ранний рейс',
    cargo: 'Забери цветы у «Лотоса» и доставь к мастерской у колеса. Береги стебли.',
    route: [10, 11, 1],
    time: 145,
    pay: 3800,
    fragile: true,
  },
  {
    name: 'До открытия',
    cargo: 'Передай ключи от колеса обозрения в мастерскую на Марине.',
    route: [13, 10],
    time: 78,
    pay: 2200,
  },
  {
    name: 'Тихий эфир',
    cargo: 'Довези хрупкий усилитель с Радиогоры до мастерской аэродрома без ударов.',
    route: [14, 15],
    time: 129,
    pay: 3900,
    fragile: true,
  },
  {
    name: 'Грузовой борт',
    cargo: 'Доставь прибывшую ночным рейсом форму для отливки на комбинат.',
    route: [15, 16],
    time: 204,
    pay: 5100,
  },
  {
    name: 'Ремонт карусели',
    cargo: 'Забери на заводе новый вал, заедь на верфь за втулкой и довези обе детали до Миража.',
    route: [16, 7, 13],
    time: 188,
    pay: 4450,
  },
]
export const depots: Place[] = facilities.map((f, id) => ({
  ...f,
  kind: f.shop ? 'shop' : 'station',
  id,
  label: f.name,
  detail: f.shop ? 'Гараж, тюнинг и ремонт' : 'АЗС · быстрый ремонт',
  point: entrance(f.ri, f.s, f.side),
}))
export const starts: Place[] = events.map((e, id) => {
  const point = (e.route ?? roads[0]).at(e.start)
  return {
    ...closest(point),
    kind: 'race',
    id,
    label: e.title,
    detail: kinds[e.kind] + ' · ' + Math.round(e.length) + ' м',
    point,
  }
})
export const stamp = (id: number) => 'delivery-' + id
export const jobs: Place[] = contracts.map((contract, id) => ({
  ...depots[contract.route[0]],
  kind: 'job',
  id,
  label: contract.name,
  detail: 'Заказ · ' + depots[contract.route[0]].label,
}))
export const yards: Place[] = hideouts.map((h, id) => ({
  ...h,
  id,
  kind: 'hideout',
  label: h.name,
  detail: 'Укрытие · зелёный навес',
}))
export const breakers: Place[] = structures.map((q) => ({
  ...q,
  kind: 'breaker',
  label: structureNames[q.kind] + ' ' + String(q.id + 1).padStart(2, '0'),
  detail: 'Обрушение · оранжевые опоры',
}))
export const escapePlace = (p: Place) => p.kind === 'hideout' || p.kind === 'breaker'
// Kept after all legacy venue IDs: a navigation destination, never a fast-travel or career venue.
const square = { ri: 24, s: 346 }
export const lumenSquare: Place = {
  ...square, point: roads[square.ri].at(square.s), kind: 'landmark', id: 0,
  label: 'Люмен · Биржевая площадь', detail: 'Юго-запад Лиоры · свободная поездка. Здесь сходятся торговые улицы нового квартала высоток.',
}
// New landmarks are appended after every old place, keeping DOM/map/save IDs stable.
export const cityLandmarks: Place[] = [
  [0,24,'Лиора · Кинотеатр «Астра»','Ар-деко · киноплощадь и солнечная корона.'],
  [2,120,'Северная линия','Меридиан · стеклянный свод транспортного терминала.'],
  [6,96,'Медный ряд','Старый город · крытые торговые ряды и вечерние огни.'],
  [35,515,'Люмен · Дом парусов','Южная дуга · концертная площадь и медные паруса.'],
  [14,1407,'Мираж · Отель у пирса','Приморский бульвар · световая аркада и колесо обозрения.'],
  [15,809,'Радиогора · Бельведер','Горная дорога · панорама обсерватории.'],
].map(([ri,s,label,detail],i) => ({
  ri: Number(ri), s: Number(s), label: String(label), detail: String(detail),
  point: roads[Number(ri)].at(Number(s)), kind: 'landmark', id: i + 1
}))
export const forestStops: Place[] = northLandmarks.map(({ ri, s, label, detail }, i) => ({
  ri, s, label, detail, point: roads[ri].at(s), kind: 'landmark', id: cityLandmarks.length + 1 + i,
}))
// Map IDs include landmarks as well as starts. Append the new meetings after
// the existing forest stops, leaving every previous destination addressable.
export const places = [
  ...starts.slice(0, 32), ...depots, ...jobs, ...yards, ...breakers, lumenSquare,
  ...starts.slice(32, firstNorthEvent), ...cityLandmarks, ...forestStops, ...starts.slice(firstNorthEvent),
]
export const pin = (p: Pose): Place => {
  const a = closest(p)
  return {
    ...a,
    point: roads[a.ri].at(a.s),
    kind: 'pin',
    id: 0,
    label: 'Моя отметка',
    detail: 'Точка на дороге',
  }
}
export const category: { [K in Category]: string } = {
  landmark: 'Ориентиры',
  race: 'Гонки',
  shop: 'Мастерские',
  station: 'АЗС',
  job: 'Заказы',
  pin: 'Отметка',
  hideout: 'Погоня',
  breaker: 'Снос',
}
export const tint: { [K in Category]: string } = {
  landmark: '#f3d795',
  race: '#42ffe0',
  shop: '#91bbff',
  station: '#fda361',
  job: '#ffd771',
  pin: '#fb78bc',
  hideout: '#55f3a5',
  breaker: '#ff9741',
}
export const numberOf = (p: Place) => (p.kind === 'pin' ? -1 : places.indexOf(p))
