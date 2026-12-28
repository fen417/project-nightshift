import type { Front } from '../frontage'
import { Batch } from '../geometry'
import { clockHouse, ferry, hotel, recordHall, spire } from './cityIcons'
import { fanTheatre, glasshouse, lodge } from './glassHalls'
import { gasholder, headframe, radar, sorter } from './industryIcons'
import type { Landscape } from './kit'
import { facade, plinth, type Site } from './plot'

// Keep large silhouettes independent of small block visibility. Stations face
// sightlines down side streets or into a bend, not necessarily the nearest lane.
export const landmarks: [string, Site, number, (a: Front) => void][] = [
  ['Сити · Створ', [50, 102, 1, 9, 29, 23], 0x56dccd, spire],
  ['Часовщики · Ратуша', [47, 828, -1, 13, 28, 23], 0xffbb66, clockHouse],
  ['Аркадная · Звук', [48, 156, -1, 9, 41, 24], 0xe94b8a, recordHall],
  ['Мираж · Причал 06', [14, 432, 1, 25, 52, 32], 0x6fd6eb, ferry],
  ['Мираж · Закат', [14, 1932, -1, 13, 52, 32], 0xff7787, hotel],
  ['Перевал · Вершина', [15, 1122, 1, 37, 34, 22], 0xffbe73, lodge],
  ['Вектор · Дальний привод', [16, 1530, -1, 9, 56, 32], 0x86caff, radar],
  ['Старый карьер · Копёр', [21, 594, 1, 29, 44, 26], 0xf08d3b, headframe],
  ['Коксохим · Газгольдер', [17, 1782, 1, 29, 65, 36], 0xf8994a, gasholder],
  ['Южные склады · Перегрузочный мост', [52, 576, -1, 9, 54, 36], 0xffaf65, sorter],
  ['Люмен · Зимний сад', [35, 438, 1, 25, 68, 31], 0x66eacb, glasshouse],
  ['Люмен · Летняя сцена', [42, 108, 1, 33, 51, 31], 0xff9a5c, fanTheatre],
]

export function districtLandmarks(ctx: Pick<Landscape, 'far' | 'light'>) {
  for (const [name, [ri, s, side, setback, w, d], tint, draw] of landmarks) {
    const b = new Batch(),
      p = facade(ri, s, side, setback)
    const a = plinth(b, ctx.light, p, w, d, tint)
    draw(a)
    ctx.light.lamps.add(p, a.y + 4.25, 10, 0.48, tint)
    ctx.far(b, name, false, draw === spire ? 810 : 535)
  }
}
