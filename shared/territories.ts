// One boundary shared by the district display, street furniture, ambience,
// overview and mini-map. Neighbours use the very same vertices in reverse.
type XY = [number, number]
const hub: XY = [217, 6]
const north: XY[] = [
  [244, 102],
  [185, 198],
  [248, 312],
  [253, 372],
  [163, 396],
  [-98, 349],
  [-205, 362],
  [-312, 416],
  [-468, 407],
]
const east: XY[] = [
  [352, -7],
  [466, 61],
  [594, 125],
  [615, 216],
  [566, 313],
  [471, 387],
  [467, 476],
]
const south: XY[] = [
  [314, -122],
  [337, -217],
  [369, -288],
  [455, -355],
  [524, -448],
]
const west: XY[] = [
  [154, -117],
  [74, -143],
  [3, -119],
  [-104, -118],
  [-212, -145],
  [-339, -198],
  [-485, -194],
]
const back = (line: XY[]) => line.slice().reverse()
export const boundaries: XY[][] = [
  [hub, ...north, [-566, 389], [-609, 289], [-624, 52], [-609, -101], [-563, -166], ...back(west)],
  [hub, ...east, [394, 558], [234, 622], [77, 662], [-152, 658], [-281, 613], [-384, 511], ...back(north)],
  [
    hub,
    ...south,
    [597, -448],
    [640, -325],
    [636, -129],
    [776, -47],
    [857, 33],
    [867, 174],
    [807, 227],
    [796, 397],
    [705, 521],
    [534, 568],
    ...back(east),
  ],
  [
    hub,
    ...west,
    [-541, -264],
    [-491, -424],
    [-333, -519],
    [-65, -517],
    [-13, -549],
    [282, -559],
    [416, -526],
    ...back(south),
  ],
]
export function districtFor({ x, z }: { x: number; z: number }) {
  for (const [area, line] of boundaries.entries()) {
    let inside = false
    for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
      const [ax, az] = line[i],
        [bx, bz] = line[j]
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
    }
    if (inside) return area
  }
  // Background buildings, water and the hills past the driveable city.
  return z < -120 ? 3 : x > 452 ? 2 : z > 353 ? 1 : 0
}
