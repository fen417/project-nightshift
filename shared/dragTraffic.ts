import type { Carrier, Closure } from './drag'

// Metres from this edition's start, occupied lanes, lead vehicle, time of
// closest approach for a typical car, then an optional staggered companion.
// Unmarked rows are illuminated physical barriers. Always leave two exits.
type Row = [number, number[]] | [number, number[], Carrier, number, Carrier?]
type Plan = { local: Row[]; online: Row[] }
const plans = {
  pier: {
    local: [
      [234, [2], 'compact', 9], [399, [0, 1]], [611, [2, 3], 'sedan', 17, 'suv'],
    ],
    online: [
      [274, [1, 2], 'sedan', 10, 'compact'], [470, [0, 3], 'compact', 15, 'suv'],
      [647, [1, 2]], [841, [0, 2], 'suv', 22, 'compact'],
      [1038, [1, 3], 'sedan', 26, 'suv'], [1228, [0, 2], 'compact', 29, 'sedan'],
    ],
  },
  runway: {
    local: [
      [251, [1, 2], 'sedan', 9, 'suv'], [448, [0, 3]], [666, [1, 2], 'sweeper', 18],
      [865, [0, 3], 'suv', 22, 'compact'], [1048, [0, 2]], [1224, [1, 3], 'compact', 28, 'sedan'],
    ],
    online: [
      [270, [1, 2], 'suv', 10, 'sedan'], [485, [0, 3], 'compact', 14, 'sedan'], [695, [1, 2]],
      [910, [0, 3], 'sweeper', 23], [1110, [0, 2], 'sedan', 27, 'suv'],
      [1315, [1, 3], 'compact', 31, 'sedan'], [1538, [0, 2], 'suv', 35, 'compact'],
      [1720, [0, 1]], [1940, [2, 3], 'hauler', 41, 'sedan'],
      [2150, [1, 2], 'sedan', 44, 'compact'], [2350, [0, 3], 'compact', 48, 'suv'],
    ],
  },
  foundry: {
    local: [
      [235, [2, 3], 'suv', 9, 'compact'], [424, [0, 1]], [621, [2, 3], 'sedan', 17, 'compact'],
      [832, [1, 2], 'hauler', 21, 'suv'],
    ],
    online: [
      [243, [2, 3], 'compact', 9, 'suv'], [418, [0, 1], 'sedan', 15, 'compact'], [616, [2, 3]],
      [798, [0, 1], 'hauler', 26, 'suv'], [997, [1, 2], 'suv', 30, 'sedan'], [1191, [0, 3]],
      [1368, [1, 3], 'compact', 38, 'sedan'], [1540, [0, 2], 'sedan', 41, 'suv'],
    ],
  },
  terraces: {
    local: [
      [220, [2, 3], 'sedan', 9, 'suv'], [384, [0, 1]], [594, [2], 'compact', 17],
    ],
    online: [
      [232, [2], 'sedan', 10], [420, [0, 3], 'compact', 15, 'sedan'], [602, [1, 2]],
      [794, [0, 2], 'suv', 24, 'compact'], [985, [1, 3], 'sedan', 29, 'suv'],
      [1170, [0, 2], 'compact', 33, 'sedan'],
    ],
  },
  embankment: {
    local: [
      [248, [1, 2], 'compact', 9, 'sedan'], [461, [0, 3], 'sedan', 16, 'suv'], [661, [0, 2]],
      [845, [1, 3], 'sweeper', 27, 'compact'], [1054, [0, 1], 'suv', 32, 'sedan'],
      [1262, [2, 3], 'compact', 36, 'sedan'],
    ],
    online: [
      [254, [0, 2], 'compact', 10, 'sedan'], [451, [1, 3]], [666, [0, 1], 'sedan', 21, 'suv'],
      [864, [2, 3], 'sweeper', 27, 'compact'], [1077, [0, 1], 'compact', 33, 'sedan'],
      [1260, [2, 3]], [1468, [1, 2], 'suv', 42, 'compact'], [1664, [0, 3], 'sedan', 47, 'compact'],
    ],
  },
  ridge: {
    local: [
      [228, [0, 2], 'compact', 9, 'sedan'], [407, [1, 3]], [621, [0, 1], 'suv', 19, 'compact'],
    ],
    online: [
      [248, [1, 2], 'sedan', 9, 'compact'], [440, [0, 3]], [614, [1, 3], 'compact', 18, 'suv'],
      [827, [0, 2], 'sedan', 25, 'compact'], [1022, [1, 2]], [1230, [0, 3], 'compact', 35, 'sedan'],
    ],
  },
} satisfies Record<string, Plan>

export type DragCourse = keyof typeof plans

export function dragTraffic(key: DragCourse, online = false): Closure[] {
  const rows: Row[] = online ? plans[key].online : plans[key].local
  return rows.map((row, index) => {
    if (row.length === 2) return { at: row[0], lanes: row[1] }
    const [at, lanes, vehicle, meet, other] = row
    // Even a delayed driver gets clear gaps between consecutive encounters.
    const previous = rows[index - 1]?.[0] ?? 0
    const travel = Math.min(124, at - previous - (index ? 116 : 148))
    return { at, lanes, vehicle, other, travel, meet }
  })
}
