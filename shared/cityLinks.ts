// Streets built *between* old neighbourhoods. Historical splines/stations stay immutable.
// All positions are metres in the gameplay graph, never strokes painted on the atlas.
import { lumenFirstRoad, lumenRoads } from './lumen'
import type { Road } from './roads'

export const cityLinkStart = lumenFirstRoad + lumenRoads.length
type XY = [number, number]
export type RoadRole = 'express' | 'avenue' | 'street' | 'lane' | 'industry' | 'country'
type Link = {
  name: string
  role: RoadRole
  width: number
  speed: number
  finish: number
  wear: number
  points: XY[]
}
const legacyRoles: RoadRole[] = [
  'express',
  'avenue',
  'avenue',
  'country',
  'express',
  'street',
  'lane',
  'country',
  'industry',
  'lane',
  'avenue',
  'street',
  'industry',
  'street',
  'avenue',
  'country',
  'express',
  'industry',
  'country',
  'express',
  'industry',
  'country',
]
export function roadRole(ri: number, links: Link[]): RoadRole {
  return (
    legacyRoles[ri] ??
    (ri >= cityLinkStart
      ? links[ri - cityLinkStart].role
      : lumenRoads[ri - lumenFirstRoad].width >= 9.5
        ? 'avenue'
        : 'street')
  )
}
export function cityLinkPlan(old: Road[]) {
  // Pick an exact station even where the old street is curved. Snapping a point
  // to its nearest control knot would create coincident lights or a broken kerb.
  const on = (ri: number, x: number, z: number): XY => {
    const r = old[ri],
      p = r.at(r.nearest({ x, z, yaw: 0 }).s)
    return [p.x, p.z]
  }
  const quaySouth: XY = [-934, -359],
    quayNorth: XY = [-927, 562]
  const exchange: XY = [-305, -260],
    arcades: XY = [-307, -9],
    press: XY = [104, 1]
  const links: Link[] = [
    // Between the hotel backs and the marina waterline, not through the bay.
    {
      name: 'Набережная Западного мола',
      role: 'avenue',
      width: 10.7,
      speed: 70,
      finish: 0xa19485,
      wear: 68,
      points: [
        [-956, -551],
        quaySouth,
        [-934, -190],
        [-934, 115],
        [-934, 385],
        quayNorth,
        [-839, 613],
        [-808, 672],
      ],
    },
    {
      name: 'Проспект Докеров',
      role: 'avenue',
      width: 10.2,
      speed: 60,
      finish: 0x978980,
      wear: 109,
      points: [
        [-1126, -362],
        quaySouth,
        [-715, -360],
        [-561, -348],
        [-468, -271],
        exchange,
        [-218, -249],
        [-154, -225],
        [-113, -164],
      ],
    },
    {
      name: 'Проспект Часовщиков',
      role: 'avenue',
      width: 9.6,
      speed: 60,
      finish: 0x827e87,
      wear: 57,
      points: [
        [-291, -456],
        exchange,
        [-305, -119],
        arcades,
        on(11, -307, 196),
        [-245, 355],
        [-161, 479],
        on(10, -196, 584),
      ],
    },
    {
      name: 'Аркадная улица',
      role: 'street',
      width: 9.1,
      speed: 50,
      finish: 0x9d9282,
      wear: 122,
      points: [[-556, -25], [-441, -22], arcades, [-195, 23]],
    },
    {
      name: 'Линия Северных садов',
      role: 'lane',
      width: 8.8,
      speed: 50,
      finish: 0x88887b,
      wear: 148,
      points: [quayNorth, [-812, 567], [-672, 568], [-605, 592], [-562, 648]],
    },
    {
      name: 'Улица Печатников',
      role: 'street',
      width: 9.1,
      speed: 50,
      finish: 0x918981,
      wear: 104,
      points: [on(0, 52, 289), [79, 238], on(1, 103, 133), press, [102, -108], [88, -216], [95, -300]],
    },
    {
      name: 'Почтовый проспект',
      role: 'avenue',
      width: 10.3,
      speed: 60,
      finish: 0x91919a,
      wear: 49,
      points: [
        press,
        [183, 0],
        on(2, 261, 28),
        [370, -26],
        [411, -95],
        [435, -158],
        [470, -169],
        on(0, 510, -151),
      ],
    },
    // Freight should not have to drive the entire works perimeter to reach the docks.
    {
      name: 'Складская магистраль',
      role: 'industry',
      width: 11.3,
      speed: 80,
      finish: 0x867b6b,
      wear: 183,
      points: [on(17, -280, -824), [-171, -826], [60, -828], [315, -826], [546, -814], on(17, 777, -769)],
    },
    {
      name: 'Проезд Южных складов',
      role: 'industry',
      width: 9.6,
      speed: 50,
      finish: 0x877c71,
      wear: 166,
      points: [[315, -826], [288, -946], [278, -1080], [290, -1190], on(17, 293, -1282)],
    },
  ]
  // [road owning the coordinate, its control point, intersecting road]. IDs
  // 0..32 remain untouched. New Lumen streets are inserted before this family.
  const id = (i: number) => cityLinkStart + i
  const nodes = [
    [id(0), 0, 14],
    [id(0), 1, id(1)],
    [id(0), 5, id(4)],
    [id(0), 7, 14],
    [id(1), 0, 14],
    [id(1), 4, 12],
    [id(1), 5, id(2)],
    [id(1), 8, 5],
    [id(2), 0, 12],
    [id(2), 2, 10],
    [id(2), 3, id(3)],
    [id(2), 4, 11],
    [id(2), 7, 10],
    [id(3), 0, 10],
    [id(3), 3, 5],
    [id(4), 4, 14],
    [id(5), 0, 0],
    [id(5), 2, 1],
    [id(5), 3, id(6)],
    [id(5), 4, 9],
    [id(5), 6, 0],
    [id(6), 2, 2],
    [id(6), 7, 0],
    [id(7), 0, 17],
    [id(7), 3, id(8)],
    [id(7), 5, 17],
    [id(8), 4, 17],
  ]
  return { links, nodes }
}
